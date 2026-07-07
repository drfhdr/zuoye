import { getConsoleApiKeys } from "@/src/api-client/console";
import { ApiKeyTable } from "@/src/components/domain/api-key/api-key-table";
import { CreateKeyFlow } from "@/src/components/domain/api-key/create-key-flow";
import { PageHeader } from "@/src/components/ui/page-header";

export const dynamic = "force-dynamic";

export default async function ConsoleApiKeysPage() {
  const keys = await getConsoleApiKeys();

  return (
    <div className="page-stack">
      <PageHeader
        title="API Keys"
        description="密钥代表账户身份；完整密钥只在创建时显示一次，此后仅可见前缀。"
        actions={<CreateKeyFlow />}
      />
      <ApiKeyTable
        rows={keys.items}
        withDisableAction
        emptyAction={<CreateKeyFlow triggerVariant="secondary" />}
      />
    </div>
  );
}
