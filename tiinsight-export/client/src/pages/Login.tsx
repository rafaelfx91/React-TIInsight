import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

export default function Login() {
  const [, setLocation] = useLocation();
  const { user, loading } = useAuth();
  const utils = trpc.useUtils();

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const statusQuery = trpc.auth.status.useQuery(undefined, { staleTime: 60_000, retry: false });

  useEffect(() => {
    if (user) setLocation("/painel");
  }, [user, setLocation]);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      setLocation("/painel");
    },
    onError: mutationError => {
      setError(mutationError.message || "Não foi possível entrar.");
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Preencha usuário e senha para continuar.");
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  return (
    <div className="relative flex min-h-screen flex-col lg:flex-row">
      {/* Painel de marca */}
      <aside className="relative hidden flex-1 overflow-hidden border-r border-border/60 lg:flex">
        <div className="absolute inset-0 grid-glow opacity-60" />
        <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-violet-600/30 blur-[110px] animate-float-slow" />
        <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-fuchsia-700/20 blur-[130px]" />

        <div className="relative z-10 flex w-full flex-col justify-between p-12 xl:p-16">
          <div className="flex items-center gap-3">
            <BrandMark className="h-11 w-11" />
            <span className="text-lg font-semibold tracking-tight text-white">
              TI <span className="text-violet-400">Insight</span>
            </span>
          </div>

          <div className="max-w-lg space-y-6">
            <p className="text-xs font-medium uppercase tracking-[0.32em] text-violet-300/80">
              Inteligência operacional
            </p>
            <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-white xl:text-5xl">
              Cada chamado conta uma história.{" "}
              <span className="bg-gradient-to-r from-violet-300 to-fuchsia-400 bg-clip-text text-transparent">
                Transforme em decisão.
              </span>
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground">
              Volume por mês, horários de pico, ranking de clientes e tempos de espera em um único
              painel — pronto para receber sua planilha de chamados.
            </p>
          </div>

          <div className="grid max-w-md grid-cols-3 gap-4 border-t border-border/60 pt-6">
            {[
              { valor: "13", rotulo: "meses de histórico" },
              { valor: "24h", rotulo: "faixas analisadas" },
              { valor: "100%", rotulo: "em português" },
            ].map(item => (
              <div key={item.rotulo}>
                <div className="mono text-2xl font-semibold text-white">{item.valor}</div>
                <div className="mt-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  {item.rotulo}
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Formulário */}
      <main className="relative flex flex-1 items-center justify-center px-5 py-12 sm:px-8">
        <div className="absolute inset-0 grid-glow opacity-30 lg:hidden" />
        <div className="relative w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark className="h-11 w-11" />
            <span className="text-lg font-semibold text-white">
              TI <span className="text-violet-400">Insight</span>
            </span>
          </div>

          <div className="panel p-7 sm:p-8">
            <div className="mb-7 space-y-1.5">
              <h2 className="text-2xl font-semibold tracking-tight text-white">Acessar o painel</h2>
              <p className="text-sm text-muted-foreground">
                Área restrita à equipe de TI. Informe suas credenciais.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-xs uppercase tracking-wider text-muted-foreground">
                  Usuário
                </Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-400/70" />
                  <Input
                    id="username"
                    autoComplete="username"
                    value={username}
                    onChange={event => setUsername(event.target.value)}
                    className="h-11 bg-black/40 pl-10"
                    placeholder="admin"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">
                  Senha
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-400/70" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    className="h-11 bg-black/40 pl-10 pr-10"
                    placeholder="••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(value => !value)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition hover:text-white"
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-red-200">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={loginMutation.isPending || loading}
                className="h-11 w-full bg-gradient-to-r from-violet-600 to-purple-700 text-[15px] font-semibold shadow-[0_14px_30px_-16px_rgba(139,92,246,0.9)] transition hover:from-violet-500 hover:to-purple-600"
              >
                {loginMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Entrar no painel <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            {statusQuery.data?.isDefaultPassword && (
            <div className="mt-6 flex items-start gap-2 rounded-lg border border-border/70 bg-black/30 px-3 py-2.5 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <span>
                Primeiro acesso: <span className="mono text-white">admin</span> /{" "}
                <span className="mono text-white">1234</span>. Troque a senha em Configurações.
              </span>
            </div>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Build Solutions · uso interno
          </p>
        </div>
      </main>
    </div>
  );
}
