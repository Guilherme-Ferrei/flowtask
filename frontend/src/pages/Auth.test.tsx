import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider } from "../context";
import { AuthPage } from "./Auth";
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
function renderAuth() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <SessionProvider>
          <AuthPage />
        </SessionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
it("validates a short password before sending credentials", async () => {
  const fetcher = vi.spyOn(globalThis, "fetch");
  renderAuth();
  await userEvent.type(screen.getByLabelText("E-mail"), "ana@example.test");
  await userEvent.type(screen.getByLabelText("Senha"), "short");
  await userEvent.click(
    screen.getByRole("button", { name: "Entrar no FlowTask" }),
  );
  expect(
    await screen.findByText("Use pelo menos 10 caracteres"),
  ).toBeInTheDocument();
  expect(fetcher).not.toHaveBeenCalled();
});
it("shows the server authentication error", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ detail: "Credenciais inválidas." }), {
      status: 401,
    }),
  );
  renderAuth();
  await userEvent.type(screen.getByLabelText("E-mail"), "ana@example.test");
  await userEvent.type(screen.getByLabelText("Senha"), "InvalidPassword!");
  await userEvent.click(
    screen.getByRole("button", { name: "Entrar no FlowTask" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Credenciais inválidas.",
  );
});
