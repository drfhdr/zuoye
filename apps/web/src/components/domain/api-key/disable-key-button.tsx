"use client";

import { useState, useTransition } from "react";

import { disableApiKeyAction } from "../../../api-client/actions";
import { Button } from "../../ui/button";
import { Modal } from "../../ui/modal";
import { useToast } from "../../ui/toast";

type DisableKeyButtonProps = {
  apiKeyId: string;
  keyName: string;
};

export const DisableKeyButton = ({ apiKeyId, keyName }: DisableKeyButtonProps) => {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const disable = () => {
    startTransition(async () => {
      const result = await disableApiKeyAction(apiKeyId);
      setOpen(false);
      if (result.ok) {
        toast({ tone: "success", title: `已停用 ${keyName}` });
      } else {
        toast({ tone: "error", title: "停用失败", description: result.message });
      }
    });
  };

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        停用
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`停用 ${keyName}？`}>
        <p>停用后该密钥的请求会立即被拒绝，此操作当前不可自助恢复。</p>
        <Button variant="cta" fullWidth loading={isPending} loadingText="停用中…" onClick={disable}>
          确认停用
        </Button>
      </Modal>
    </>
  );
};
