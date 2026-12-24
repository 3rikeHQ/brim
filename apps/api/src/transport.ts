import type { TransportConfig } from "@3rike-connect/contracts";
import type pg from "pg";

export async function readTransportConfig(
  db: pg.Pool | pg.PoolClient,
  projectId: string,
): Promise<TransportConfig> {
  const { rows } = await db.query<{
    walletconnect_enabled: boolean;
    walletconnect_project_id: string | null;
    revision: number;
  }>("select * from project_transport_configs where project_id = $1", [projectId]);
  return {
    enabled: rows[0]?.walletconnect_enabled ?? true,
    walletConnectProjectId: rows[0]?.walletconnect_project_id ?? null,
    revision: rows[0]?.revision ?? 0,
    managed: { eligible: false, binding: null },
  };
}
