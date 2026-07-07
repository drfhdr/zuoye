import { getAdminApiKeys } from "@/src/api-client/admin";
import { ApiKeyTable } from "@/src/components/domain/api-key/api-key-table";
import { PageHeader } from "@/src/components/ui/page-header";

export const dynamic = "force-dynamic";

export default async function AdminApiKeysPage() {
  const keys = await getAdminApiKeys();

  return (
    <div className="page-stack">
      <PageHeader title="API Keys" description="全部账户的密钥 metadata；不含 secret。" />
      <ApiKeyTable rows={keys.items} withAccountColumn />
    </div>
  );
}
