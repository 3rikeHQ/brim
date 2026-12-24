import type { DiagnosticRecord, TransportConfig } from "@brim/contracts";
import { request } from "../../../server-api";
import { Problem } from "../../../ui";
import { projectPath } from "./load";
import { SetUp } from "./set-up";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const base = projectPath((await params).id);
  const [transport, report] = await Promise.all([
    request<TransportConfig>(`${base}/transport-config`),
    request<{ diagnostics: DiagnosticRecord[] }>(`${base}/transport-config/diagnostics`),
  ]);
  if (transport.error) return <Problem text={transport.error.message} />;
  if (report.error) return <Problem text={report.error.message} />;
  return <SetUp transport={transport.data} tests={report.data.diagnostics} />;
}
