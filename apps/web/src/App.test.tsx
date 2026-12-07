import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { App } from "./App";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.removeItem("forge-demo-state");
  window.sessionStorage.setItem("forge-demo-mode", "active");
  delete document.documentElement.dataset.theme;
});

afterEach(cleanup);

describe("navegação", () => {
  it("mantém as quatro abas e abre o Kanban", () => {
    render(<App />);
    const navigation = within(screen.getByRole("navigation", { name: "Navegação principal" }));

    for (const label of ["Home", "Projetos", "Kanban", "Configurações"]) {
      expect(navigation.getByRole("button", { name: label })).toBeTruthy();
    }

    fireEvent.click(navigation.getByRole("button", { name: "Kanban" }));
    expect(screen.getByRole("heading", { level: 1, name: "Kanban" })).toBeTruthy();
    expect(screen.getByText("Cada cartão representa um projeto. Atividades ficam dentro do projeto.")).toBeTruthy();
  });

  it("mantém a lista sem projetos fictícios", () => {
    render(<App />);
    const navigation = within(screen.getByRole("navigation", { name: "Navegação principal" }));
    fireEvent.click(navigation.getByRole("button", { name: "Projetos" }));

    expect(screen.getByText("Nenhum projeto cadastrado")).toBeTruthy();
    expect(screen.queryByText("Projeto de exemplo")).toBeNull();
  });
});

describe("tema", () => {
  it("começa em Dark e mantém escolha Light sem persistir no dispositivo", () => {
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("dark");

    const navigation = within(screen.getByRole("navigation", { name: "Navegação principal" }));
    fireEvent.click(navigation.getByRole("button", { name: "Configurações" }));
    fireEvent.click(screen.getByRole("button", { name: "Claro" }));

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("forge-theme")).toBeNull();
  });
});

describe("calendário", () => {
  it("permite alternar entre mês, semana e dia", () => {
    render(<App />);

    const weekButton = screen.getByRole("button", { name: "Semana" });
    fireEvent.click(weekButton);
    expect(weekButton.getAttribute("aria-pressed")).toBe("true");

    const dayButton = screen.getByRole("button", { name: "Dia" });
    fireEvent.click(dayButton);
    expect(dayButton.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("demo de projetos", () => {
  function openKanban() {
    render(<App />);
    const navigation = within(screen.getByRole("navigation", { name: "Navegação principal" }));
    fireEvent.click(navigation.getByRole("button", { name: "Kanban" }));
  }

  it("cria projeto e atividade e calcula progresso pelo checklist", async () => {
    openKanban();
    fireEvent.click(screen.getByRole("button", { name: "Novo projeto" }));
    fireEvent.change(screen.getByLabelText("Nome do projeto"), { target: { value: "Projeto de teste" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await screen.findByRole("dialog");

    fireEvent.change(screen.getByRole("textbox", { name: "Nova atividade" }), { target: { value: "Preparar planejamento" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Concluir atividade: Preparar planejamento" }));

    expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
  });

  it("pausa com justificativa e preserva a coluna do projeto", async () => {
    openKanban();
    fireEvent.click(screen.getByRole("button", { name: "Novo projeto" }));
    fireEvent.change(screen.getByLabelText("Nome do projeto"), { target: { value: "Projeto pausável" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Iniciar execução" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Motivo da pausa" }), { target: { value: "Mudou o foco" } });
    fireEvent.click(screen.getByRole("button", { name: "Pausar" }));

    await waitFor(() => expect(screen.getAllByText("Pausado").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Mudou o foco").length).toBeGreaterThan(0);
    expect((screen.getByLabelText("Coluna do Kanban") as HTMLSelectElement).value).toBe("in-progress");
  });

  it("concluir força 100% e encerra o ciclo", async () => {
    openKanban();
    fireEvent.click(screen.getByRole("button", { name: "Novo projeto" }));
    fireEvent.change(screen.getByLabelText("Nome do projeto"), { target: { value: "Projeto concluído" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByLabelText("Coluna do Kanban"), { target: { value: "done" } });

    expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
    expect(screen.getByText("O ciclo foi encerrado. Progresso permanece em 100%.")).toBeTruthy();
    expect((screen.getByLabelText("Coluna do Kanban") as HTMLSelectElement).disabled).toBe(true);
  });
});
