import type { Problem } from "./types";

const DEFAULT_API_BASE_URL = "http://localhost:8787";

export type ApiArea = "console" | "admin";

export const apiBaseUrl = () =>
  (process.env.MODEIO_WEB_API_BASE_URL ?? DEFAULT_API_BASE_URL).replace(/\/$/, "");

export class InternalApiError extends Error {
  readonly status: number;
  readonly problem: Problem | null;

  constructor(path: string, status: number, problem: Problem | null) {
    super(`Internal API ${path} responded ${status}`);
    this.name = "InternalApiError";
    this.status = status;
    this.problem = problem;
  }
}

// 认证透传挂点：admin 加 dev staff 头；将来 Better Auth 在此处透传 session cookie。
const internalHeaders = (area: ApiArea): Record<string, string> =>
  area === "admin" ? { "X-ModeIO-Dev-Staff": "true" } : {};

const parseProblem = async (response: Response): Promise<Problem | null> => {
  try {
    const body = (await response.json()) as Problem;
    return typeof body === "object" && body !== null && "detail" in body ? body : null;
  } catch {
    return null;
  }
};

const request = async (
  path: string,
  area: ApiArea,
  init: RequestInit = {}
): Promise<Response> =>
  fetch(`${apiBaseUrl()}${path}`, {
    cache: "no-store",
    ...init,
    headers: { ...internalHeaders(area), ...(init.headers ?? {}) }
  });

export const fetchInternal = async <T>(path: string, area: ApiArea = "console"): Promise<T> => {
  const response = await request(path, area);
  if (!response.ok) {
    throw new InternalApiError(path, response.status, await parseProblem(response));
  }
  return (await response.json()) as T;
};

export const fetchInternalOrNull = async <T>(
  path: string,
  area: ApiArea = "console"
): Promise<T | null> => {
  const response = await request(path, area);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new InternalApiError(path, response.status, await parseProblem(response));
  }
  return (await response.json()) as T;
};

export const postInternal = async <T>(
  path: string,
  body: unknown,
  area: ApiArea = "console"
): Promise<T> => {
  const response = await request(path, area, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {})
  });
  if (!response.ok) {
    throw new InternalApiError(path, response.status, await parseProblem(response));
  }
  return (await response.json()) as T;
};

export const toUserMessage = (error: unknown): string => {
  if (error instanceof InternalApiError && error.problem?.detail) {
    return error.problem.detail;
  }
  return "请求失败，请稍后重试。";
};
