import { useState, type FormEvent } from "react";

interface SignInPageProps {
  configured: boolean;
  onSignIn: (email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onOpenDemo: () => void;
}

function getAuthErrorMessage(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : "";

  if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(code)) {
    return "E-mail ou senha inválidos.";
  }
  if (code === "auth/too-many-requests") return "Muitas tentativas. Aguarde e tente novamente.";
  return "Não foi possível autenticar. Tente novamente.";
}

export function SignInPage({ configured, onSignIn, onResetPassword, onOpenDemo }: SignInPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsBusy(true);
    try {
      await onSignIn(email.trim(), password);
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleResetPassword() {
    if (!email.trim()) {
      setMessage("Informe seu e-mail para receber a recuperação de senha.");
      return;
    }

    setMessage("");
    setIsBusy(true);
    try {
      await onResetPassword(email.trim());
      setMessage("Se a conta existir, você receberá instruções de recuperação.");
    } catch {
      setMessage("Não foi possível solicitar a recuperação agora.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <main className="auth-screen auth-split">
      <section className="auth-showcase" aria-label="Sobre o Forge">
        <p className="eyebrow">CENTRAL DE PROJETOS</p>
        <h2>Seus projetos, <span>do plano à entrega.</span></h2>
        <p className="muted-copy">Kanban, calendário, cronômetro individual e auditoria da equipe em um só lugar.</p>
        <img className="auth-hero" src="/hero.svg" alt="Ilustração do Forge com quadro Kanban, progresso dos projetos e cronômetro" width={640} height={520} />
        <ul className="auth-features">
          <li>Um projeto em execução por vez, com pausa justificada</li>
          <li>Horas confirmadas por pessoa</li>
          <li>Logs de ações e erros para o admin</li>
        </ul>
      </section>
      <section className="auth-panel" aria-labelledby="signin-title">
        <a className="brand auth-brand" href="#signin" onClick={(event) => event.preventDefault()}>
          <img className="brand-logo" src="/favicon.svg" alt="" width={32} height={32} />
          <span>forge</span>
        </a>
        <p className="eyebrow">ESPAÇO DE TRABALHO</p>
        <h1 id="signin-title">Entrar no Forge</h1>
        <p className="muted-copy">Acesso de contas reais por convite do admin.</p>

        {configured ? (
          <form className="auth-form" onSubmit={handleSignIn}>
            <label htmlFor="signin-email">E-mail</label>
            <input autoComplete="username" id="signin-email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
            <label htmlFor="signin-password">Senha</label>
            <input autoComplete="current-password" id="signin-password" onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
            {message && <p className="auth-message" role="status">{message}</p>}
            <button className="button button-primary" disabled={isBusy} type="submit">{isBusy ? "Entrando…" : "Entrar"}</button>
            <button className="auth-link" disabled={isBusy} onClick={() => void handleResetPassword()} type="button">Esqueci minha senha</button>
          </form>
        ) : (
          <p className="auth-message" role="status">Firebase ainda não foi configurado para este ambiente.</p>
        )}

        <div className="auth-divider"><span>ou</span></div>
        <button className="button button-secondary" onClick={onOpenDemo} type="button">Abrir demonstração temporária</button>
        <p className="auth-footnote">Dados da demonstração ficam nesta aba e somem quando ela for fechada.</p>
      </section>
    </main>
  );
}
