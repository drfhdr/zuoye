"use client";

import { useActionState, useState } from "react";

import { createApiKeyAction, type CreateKeyState } from "../../../api-client/actions";
import { Button } from "../../ui/button";
import { CopyButton } from "../../ui/copy-button";
import { Input } from "../../ui/input";
import { Modal } from "../../ui/modal";
import styles from "./create-key-flow.module.css";

const initialState: CreateKeyState = { status: "idle" };

const CreateKeyModal = ({ onClose }: { onClose: () => void }) => {
  const [state, formAction, isPending] = useActionState(createApiKeyAction, initialState);

  if (state.status === "created") {
    return (
      <Modal open onClose={onClose} title="API Key 已创建">
        <p className={styles.notice}>
          完整密钥仅显示这一次，请立即复制保存；关闭后只能看到前缀。
        </p>
        <div className={styles.secretRow}>
          <code className={styles.secret}>{state.secret}</code>
          <CopyButton text={state.secret} />
        </div>
        <Button variant="cta" fullWidth onClick={onClose}>
          我已保存，关闭
        </Button>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title="创建 API Key">
      <form action={formAction} className={styles.form}>
        <p className={styles.notice}>
          创建后返回一次性完整密钥；密钥代表账户身份，请妥善保管。
        </p>
        <Input
          label="API Key 名称"
          name="name"
          placeholder="例如：生产环境"
          error={state.status === "error" ? state.fieldError : undefined}
          autoFocus
        />
        {state.status === "error" && !state.fieldError ? (
          <p className={styles.formError}>{state.message}</p>
        ) : null}
        <Button variant="cta" fullWidth type="submit" loading={isPending} loadingText="创建中…">
          创建
        </Button>
      </form>
    </Modal>
  );
};

export const CreateKeyFlow = ({
  triggerVariant = "primary"
}: {
  triggerVariant?: "primary" | "secondary";
}) => {
  const [open, setOpen] = useState(false);
  // 每次打开换 key 强制 remount，清空上一轮 useActionState 里的 secret 残留。
  const [session, setSession] = useState(0);

  const openModal = () => {
    setSession((value) => value + 1);
    setOpen(true);
  };

  return (
    <>
      <Button variant={triggerVariant} onClick={openModal}>
        创建 API Key
      </Button>
      {open ? <CreateKeyModal key={session} onClose={() => setOpen(false)} /> : null}
    </>
  );
};
