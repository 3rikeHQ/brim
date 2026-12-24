import {
  ConnectProvider,
  useConnectModal,
  useConnections,
  use3rikeConnect,
  useTransportStatus,
} from "@3rike-connect/react";
import { STELLAR_TESTNET } from "@3rike-connect/stellar";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const projectId: string = import.meta.env.VITE_3RIKE_PROJECT_ID ?? "";

function Demo() {
  const { status, error, client } = use3rikeConnect();
  const connections = useConnections();
  const transport = useTransportStatus();
  const modal = useConnectModal();
  return (
    <main>
      <h1>React demo</h1>
      <p>
        {error ? error.message : status}
        {transport && `, mobile wallets: ${transport.status}`}
      </p>
      <button disabled={!modal.isAvailable} onClick={() => modal.open()}>
        Connect wallet
      </button>
      <ul>
        {connections.map((c) => (
          <li key={c.connectionId}>
            {c.walletId} via {c.transport}{" "}
            <button onClick={() => void client?.disconnectWallet(c.connectionId)}>
              Disconnect
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {projectId ? (
      <ConnectProvider
        options={{
          projectId,
          apiUrl: import.meta.env.VITE_3RIKE_API_URL || "http://localhost:8787",
          chains: [STELLAR_TESTNET],
          walletConnectProjectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || undefined,
        }}
      >
        <Demo />
      </ConnectProvider>
    ) : (
      <p>Set VITE_3RIKE_PROJECT_ID to run this demo.</p>
    )}
  </StrictMode>,
);
