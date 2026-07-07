"use server";

import { revalidatePath } from "next/cache";

import { postInternal, toUserMessage } from "./http";
import type { ConsoleApiKey, CreateApiKeyResponse } from "./types";

// 预期失败一律 return 状态对象：生产环境 throw 会被 Next 脱敏成 digest，客户端拿不到文案。
export type CreateKeyState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldError?: string }
  | { status: "created"; apiKey: ConsoleApiKey; secret: string };

export const createApiKeyAction = async (
  _prev: CreateKeyState,
  formData: FormData
): Promise<CreateKeyState> => {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) {
    return { status: "error", message: "请填写名称", fieldError: "请输入 API Key 名称" };
  }

  try {
    const created = await postInternal<CreateApiKeyResponse>("/console/api-keys", { name });
    revalidatePath("/console/api-keys");
    return { status: "created", apiKey: created.api_key, secret: created.secret };
  } catch (error) {
    return { status: "error", message: toUserMessage(error) };
  }
};

export const disableApiKeyAction = async (
  apiKeyId: string
): Promise<{ ok: boolean; message?: string }> => {
  try {
    await postInternal<ConsoleApiKey>(
      `/console/api-keys/${encodeURIComponent(apiKeyId)}/disable`,
      {}
    );
    revalidatePath("/console/api-keys");
    return { ok: true };
  } catch (error) {
    return { ok: false, message: toUserMessage(error) };
  }
};
