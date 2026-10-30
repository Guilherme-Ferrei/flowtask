import { useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Check, Layers } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { useSession } from "../context";
import { post } from "../lib/api";
const schema = z.object({
  email: z.email("Informe um e-mail válido"),
  password: z.string().min(10, "Use pelo menos 10 caracteres"),
  name: z.string().optional(),
});
type Values = z.infer<typeof schema>;
export function AuthPage({ registering = false }: { registering?: boolean }) {
  const { user, login } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from =
    typeof location.state?.from === "string" &&
    location.state.from.startsWith("/") &&
    !location.state.from.startsWith("//")
      ? location.state.from
      : "/";
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });
  if (user) return <Navigate to={from} replace />;
  const submit = async (values: Values) => {
    setError("");
    try {
      if (registering) await post("/auth/register/", values);
      await login(values.email, values.password);
      navigate(from);
    } catch (error) {
      setError((error as Error).message);
    }
  };
  return (
    <main className="auth">
      <section className="auth-story">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Layers />
          </span>
          flowtask<span className="brand-dot">.</span>
        </Link>
        <div>
          <span className="eyebrow">MENOS ATRITO. MAIS MOVIMENTO.</span>
          <h1>
            Grandes ideias.
            <br />
            Trabalho em sintonia.
          </h1>
          <p>
            Um espaço para conectar pessoas, organizar projetos e transformar
            planos em entregas.
          </p>
          <ul>
            {[
              "Clareza em cada etapa do projeto",
              "Toda a equipe na mesma página",
              "Decisões guiadas por dados reais",
            ].map((text) => (
              <li key={text}>
                <Check size={18} />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <small>Seu próximo grande projeto começa aqui.</small>
      </section>
      <section className="auth-form">
        <div className="form-wrap">
          <span className="eyebrow">SEU ESPAÇO DE TRABALHO</span>
          <h2>{registering ? "Crie sua conta" : "Bom ter você de volta"}</h2>
          <p>
            {registering
              ? "Organize o que importa. Comece gratuitamente."
              : "Entre para continuar de onde parou."}
          </p>
          <form onSubmit={handleSubmit(submit)}>
            {registering && (
              <label>
                Seu nome
                <input autoComplete="name" required {...register("name")} />
              </label>
            )}
            <label>
              E-mail
              <input
                type="email"
                autoComplete="email"
                placeholder="voce@empresa.com"
                {...register("email")}
              />
              {errors.email && (
                <small className="field-error">{errors.email.message}</small>
              )}
            </label>
            <label>
              Senha
              <input
                type="password"
                autoComplete={registering ? "new-password" : "current-password"}
                placeholder="Pelo menos 10 caracteres"
                {...register("password")}
              />
              {errors.password && (
                <small className="field-error">{errors.password.message}</small>
              )}
            </label>
            {!registering && (
              <Link className="forgot" to="/forgot-password">
                Esqueceu sua senha?
              </Link>
            )}
            {error && (
              <p role="alert" className="field-error">
                {error}
              </p>
            )}
            <Button disabled={isSubmitting} type="submit">
              {isSubmitting
                ? "Aguarde…"
                : registering
                  ? "Criar conta"
                  : "Entrar no FlowTask"}
              <ArrowRight size={17} />
            </Button>
          </form>
          <p className="auth-switch">
            {registering ? "Já tem uma conta?" : "Novo por aqui?"}{" "}
            <Link
              to={registering ? "/login" : "/register"}
              state={location.state}
            >
              {registering ? "Entrar" : "Criar uma conta"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
export function RecoveryPage() {
  const [params] = useSearchParams();
  const reset = params.has("token");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <main className="recovery">
      <div className="panel">
        <Layers className="accent" />
        <h1>{reset ? "Defina sua nova senha" : "Recupere seu acesso"}</h1>
        <p>
          {done
            ? "Solicitação concluída. Confira seu e-mail ou entre com a nova senha."
            : "Enviaremos um link seguro para redefinir sua senha."}
        </p>
        {!done && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const data = new FormData(e.currentTarget);
              try {
                await post(
                  reset ? "/auth/reset-password/" : "/auth/recovery/",
                  reset
                    ? {
                        uid: params.get("uid"),
                        token: params.get("token"),
                        password: data.get("password"),
                      }
                    : { email: data.get("email") },
                );
                setDone(true);
              } catch (error) {
                toast.error((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              {reset ? "Nova senha" : "E-mail"}
              <input
                required
                name={reset ? "password" : "email"}
                type={reset ? "password" : "email"}
                minLength={reset ? 10 : undefined}
              />
            </label>
            <Button disabled={busy}>Continuar</Button>
          </form>
        )}
        <Link to="/login">Voltar para o login</Link>
      </div>
    </main>
  );
}
