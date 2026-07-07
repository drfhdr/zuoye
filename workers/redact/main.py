"""Postgres-backed Redact worker for the current Redact baseline."""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
import json
import os
from pathlib import Path, PurePosixPath
import signal
import time
import traceback
from typing import Any

import boto3
from botocore.client import Config
from jsonschema import Draft202012Validator
import psycopg
from psycopg.rows import dict_row

from engines.redact.contract import RedactionEngineRequest
from engines.redact.redact import run_redaction


LOCK_SECONDS = 300
MAX_ATTEMPTS = 3
OUTPUT_TTL_SECONDS = 24 * 60 * 60
SUPPORTED_INPUT_TYPES = {"text", "markdown", "docx", "pdf", "pptx"}
OUTPUT_EXTENSIONS = {
    "text": ".txt",
    "markdown": ".md",
    "docx": ".docx",
    "pdf": ".pdf",
    "pptx": ".pptx",
}
OUTPUT_CONTENT_TYPES = {
    "text": "text/plain",
    "markdown": "text/markdown",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pdf": "application/pdf",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}
ROOT_DIR = Path(__file__).resolve().parents[2]
INTERNAL_SCHEMA_DIR = ROOT_DIR / "packages" / "contracts" / "schemas" / "internal"


def load_internal_schema(filename: str) -> dict[str, Any]:
    with (INTERNAL_SCHEMA_DIR / filename).open(encoding="utf-8") as handle:
        return json.load(handle)


WORK_ITEM_VALIDATOR = Draft202012Validator(
    load_internal_schema("redaction-job-work-item.schema.json")
)
WORKER_RESULT_VALIDATOR = Draft202012Validator(
    load_internal_schema("redaction-worker-result.schema.json")
)


def validate_internal_schema(
    validator: Draft202012Validator,
    payload: dict[str, Any],
    name: str,
) -> None:
    errors = sorted(validator.iter_errors(payload), key=lambda error: error.path)
    if errors:
        detail = "; ".join(
            f"{'/'.join(str(part) for part in error.path) or '/'} {error.message}"
            for error in errors
        )
        raise RuntimeError(f"{name} failed internal schema validation: {detail}")


@dataclass(frozen=True)
class WorkerConfig:
    database_url: str
    object_storage_endpoint: str
    object_storage_region: str
    object_storage_bucket: str
    object_storage_access_key_id: str
    object_storage_secret_access_key: str
    worker_id: str
    poll_interval_seconds: float


def required_env(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def load_config(poll_interval_seconds: float | None) -> WorkerConfig:
    return WorkerConfig(
        database_url=required_env("DATABASE_URL"),
        object_storage_endpoint=required_env("OBJECT_STORAGE_ENDPOINT"),
        object_storage_region=required_env("OBJECT_STORAGE_REGION"),
        object_storage_bucket=required_env("OBJECT_STORAGE_BUCKET"),
        object_storage_access_key_id=required_env("OBJECT_STORAGE_ACCESS_KEY_ID"),
        object_storage_secret_access_key=required_env("OBJECT_STORAGE_SECRET_ACCESS_KEY"),
        worker_id=os.environ.get("REDACT_WORKER_ID", f"redact-worker-{os.getpid()}"),
        poll_interval_seconds=poll_interval_seconds
        if poll_interval_seconds is not None
        else float(os.environ.get("REDACT_WORKER_POLL_SECONDS", "1")),
    )


def create_s3_client(config: WorkerConfig):
    return boto3.client(
        "s3",
        endpoint_url=config.object_storage_endpoint,
        region_name=config.object_storage_region,
        aws_access_key_id=config.object_storage_access_key_id,
        aws_secret_access_key=config.object_storage_secret_access_key,
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
    )


def claim_job(conn: psycopg.Connection[dict[str, Any]], config: WorkerConfig):
    with conn.transaction():
        row = conn.execute(
            """
            WITH next_job AS (
              SELECT job_id
              FROM app.redaction_job
              WHERE status = 'queued'
                 OR (
                   status = 'processing'
                   AND lock_expires_at < now()
                   AND attempt_count < %s
                 )
              ORDER BY created_at
              FOR UPDATE SKIP LOCKED
              LIMIT 1
            )
            UPDATE app.redaction_job
            SET status = 'processing',
                locked_by = %s,
                lock_expires_at = now() + (%s || ' seconds')::interval,
                attempt_count = attempt_count + 1,
                updated_at = now()
            WHERE job_id = (SELECT job_id FROM next_job)
            RETURNING
              job_id,
              request_id,
              account_id,
              tenant_id,
              api_key_id,
              input_source,
              input_type_hint,
              input_type,
              input_object_key,
              input_filename,
              input_size_bytes,
              effective_policy_json,
              request_metadata_json,
              redaction_style,
              attempt_count
            """,
            (MAX_ATTEMPTS, config.worker_id, LOCK_SECONDS),
        ).fetchone()
        if row:
            validate_internal_schema(WORK_ITEM_VALIDATOR, row, "Redaction work item")
        return row


def extension_for_type(input_type: str) -> str:
    return OUTPUT_EXTENSIONS.get(input_type, ".txt")


def output_filename(job: dict[str, Any], input_type: str) -> str:
    original = job.get("input_filename")
    if not original:
        return f"{job['job_id']}.redacted{extension_for_type(input_type)}"

    path = PurePosixPath(original)
    suffix = path.suffix or extension_for_type(input_type)
    return f"{path.stem}.redacted{suffix}"


def content_type_for_input(input_type: str) -> str:
    return OUTPUT_CONTENT_TYPES.get(input_type, "application/octet-stream")


def unsupported_error(job: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "https://docs.modeio.com/errors/unsupported-file",
        "title": "Unsupported file",
        "status": 415,
        "detail": "文件类型不在当前 Redact 输入范围内。",
        "code": "UNSUPPORTED_FILE",
        "request_id": job["request_id"],
        "retryable": False,
    }


def failed_error(job: dict[str, Any], detail: str) -> dict[str, Any]:
    return {
        "type": "https://docs.modeio.com/errors/redaction-failed",
        "title": "Redaction failed",
        "status": 500,
        "detail": detail,
        "code": "REDACTION_FAILED",
        "request_id": job["request_id"],
        "retryable": True,
    }


def validate_worker_result(result: dict[str, Any]) -> None:
    validate_internal_schema(WORKER_RESULT_VALIDATOR, result, "Redaction worker result")


def terminal_result_base(
    config: WorkerConfig,
    job: dict[str, Any],
    status: str,
    completed_at: datetime,
    page_count: int | None = None,
    extracted_chars: int | None = None,
    provider_trace: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "job_id": job["job_id"],
        "request_id": job["request_id"],
        "worker_id": config.worker_id,
        "status": status,
        "input_type": job.get("input_type") or job.get("input_type_hint"),
        "page_count": page_count,
        "extracted_chars": extracted_chars,
        "detected_categories": [],
        "redaction_count": 0,
        "warnings": [],
        "provider_trace": provider_trace,
        "completed_at": completed_at.isoformat(),
    }


def mark_unsupported(
    conn: psycopg.Connection[dict[str, Any]],
    config: WorkerConfig,
    job: dict[str, Any],
    error: dict[str, Any] | None = None,
) -> None:
    completed_at = datetime.now(UTC)
    error = error or unsupported_error(job)
    validate_worker_result(
        {
            **terminal_result_base(config, job, "unsupported", completed_at),
            "error": error,
        }
    )
    conn.execute(
        """
        UPDATE app.redaction_job
        SET status = 'unsupported',
            error_json = %s::jsonb,
            completed_at = %s,
            updated_at = now()
        WHERE job_id = %s
        """,
        (json.dumps(error), completed_at, job["job_id"]),
    )
    conn.commit()


def mark_failed(
    conn: psycopg.Connection[dict[str, Any]],
    config: WorkerConfig,
    job: dict[str, Any],
    detail: str,
    error: dict[str, Any] | None = None,
) -> None:
    completed_at = datetime.now(UTC)
    error = error or failed_error(job, detail)
    validate_worker_result(
        {
            **terminal_result_base(config, job, "failed", completed_at),
            "error": error,
        }
    )
    conn.execute(
        """
        UPDATE app.redaction_job
        SET status = 'failed',
            error_json = %s::jsonb,
            completed_at = %s,
            updated_at = now()
        WHERE job_id = %s
        """,
        (json.dumps(error), completed_at, job["job_id"]),
    )
    conn.commit()


def process_job(
    conn: psycopg.Connection[dict[str, Any]],
    s3_client,
    config: WorkerConfig,
    job: dict[str, Any],
) -> None:
    input_type = job.get("input_type") or job.get("input_type_hint")
    if not input_type or input_type not in SUPPORTED_INPUT_TYPES:
        mark_unsupported(conn, config, job)
        return

    input_object = s3_client.get_object(
        Bucket=config.object_storage_bucket,
        Key=job["input_object_key"],
    )
    input_bytes = input_object["Body"].read()

    effective_policy = job.get("effective_policy_json") or {}
    engine_request = RedactionEngineRequest(
        job_id=job["job_id"],
        request_id=job["request_id"],
        input_source=job["input_source"],
        input_type=input_type,
        input_filename=job.get("input_filename"),
        input_size_bytes=len(input_bytes),
        effective_policy_json=effective_policy,
        redaction_style=job.get("redaction_style") or "mask",
        input_bytes=input_bytes,
    )
    result = run_redaction(engine_request)

    if result.status == "unsupported":
        mark_unsupported(conn, config, job, result.error)
        return

    if result.status == "failed":
        detail = (
            result.error.get("detail")
            if isinstance(result.error, dict) and isinstance(result.error.get("detail"), str)
            else "文档处理失败。"
        )
        mark_failed(conn, config, job, detail, result.error)
        return

    if result.output_bytes is None:
        mark_failed(conn, config, job, "Engine completed without output bytes.")
        return

    output_metadata = result.output_metadata or {}
    output_mime_type = (
        output_metadata.get("mime_type")
        if isinstance(output_metadata.get("mime_type"), str)
        else content_type_for_input(input_type)
    )
    page_count = output_metadata.get("page_count")
    if not isinstance(page_count, int):
        page_count = None
    extracted_chars = output_metadata.get("extracted_chars")
    if not isinstance(extracted_chars, int):
        extracted_chars = None

    output_key = f"redactions/{job['tenant_id']}/{job['job_id']}/output"
    output_bytes = result.output_bytes
    output_expires_at = datetime.now(UTC) + timedelta(seconds=OUTPUT_TTL_SECONDS)
    completed_at = datetime.now(UTC)

    s3_client.put_object(
        Bucket=config.object_storage_bucket,
        Key=output_key,
        Body=output_bytes,
        ContentType=output_mime_type,
    )

    validate_worker_result(
        {
            **terminal_result_base(
                config,
                job,
                "completed",
                completed_at,
                page_count,
                extracted_chars,
                result.provider_trace,
            ),
            "input_type": input_type,
            "output": {
                "output_object_key": output_key,
                "output_filename": output_filename(job, input_type),
                "output_mime_type": output_mime_type,
                "output_size_bytes": len(output_bytes),
                "output_expires_at": output_expires_at.isoformat(),
            },
            "detected_categories": result.detected_categories,
            "redaction_count": result.redaction_count,
            "warnings": result.warnings,
        }
    )

    conn.execute(
        """
        UPDATE app.redaction_job
        SET status = 'completed',
            input_type = %s,
            output_object_key = %s,
            output_filename = %s,
            output_mime_type = %s,
            output_size_bytes = %s,
            output_expires_at = %s,
            detected_categories = %s::jsonb,
            redaction_count = %s,
            warnings_json = %s::jsonb,
            completed_at = %s,
            updated_at = now()
        WHERE job_id = %s
        """,
        (
            input_type,
            output_key,
            output_filename(job, input_type),
            output_mime_type,
            len(output_bytes),
            output_expires_at,
            json.dumps(result.detected_categories),
            result.redaction_count,
            json.dumps(result.warnings),
            completed_at,
            job["job_id"],
        ),
    )
    conn.commit()


def delete_input_object(s3_client, config: WorkerConfig, job: dict[str, Any]) -> None:
    """终态后 best-effort 删除输入对象；对象存储 lifecycle 规则兜底。"""
    try:
        s3_client.delete_object(
            Bucket=config.object_storage_bucket,
            Key=job["input_object_key"],
        )
    except Exception:
        pass


def run_worker(config: WorkerConfig, once: bool) -> int:
    stop_requested = False

    def request_stop(_signum, _frame):
        nonlocal stop_requested
        stop_requested = True

    signal.signal(signal.SIGTERM, request_stop)
    signal.signal(signal.SIGINT, request_stop)

    s3_client = create_s3_client(config)
    print(f"Redact worker {config.worker_id} started.")

    conn: psycopg.Connection[dict[str, Any]] | None = None
    try:
        while not stop_requested:
            try:
                if conn is None or conn.closed:
                    conn = psycopg.connect(config.database_url, row_factory=dict_row)
                job = claim_job(conn, config)
            except psycopg.Error:
                # 瞬时数据库错误（连接中断、本地 schema 重建窗口）不终止 worker。
                traceback.print_exc()
                if conn is not None and (conn.closed or conn.broken):
                    conn = None
                if once:
                    return 1
                time.sleep(config.poll_interval_seconds)
                continue

            if not job:
                if once:
                    return 0
                time.sleep(config.poll_interval_seconds)
                continue

            try:
                process_job(conn, s3_client, config, job)
                print(f"Processed {job['job_id']}.")
            except UnicodeDecodeError:
                mark_unsupported(conn, config, job)
            except Exception:
                # 对外错误保持通用文案；异常细节只进日志。
                traceback.print_exc()
                mark_failed(conn, config, job, "文档处理失败。")

            delete_input_object(s3_client, config, job)

            if once:
                return 0
    finally:
        if conn is not None and not conn.closed:
            conn.close()

    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--poll-interval", type=float)
    args = parser.parse_args()

    config = load_config(args.poll_interval)
    return run_worker(config, once=args.once)


if __name__ == "__main__":
    raise SystemExit(main())
