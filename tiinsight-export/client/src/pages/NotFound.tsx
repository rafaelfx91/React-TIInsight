import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Home } from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "wouter";

// Hosting answers this path with HTTP 404 while still serving the app.
const NOT_FOUND_PATH = "/404";

// Render for unknown routes and for items the server confirmed missing (e.g. `/page/:id`).
// The redirect is irreversible: never render while loading, on other errors, or before auth resolves.
export default function NotFound() {
  const [, setLocation] = useLocation();

  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);

    // Full-page navigation: a client-side route change sends no request, so no 404 status.
    if (window.location.pathname.replace(/\/$/, "") !== NOT_FOUND_PATH) {
      window.location.replace(NOT_FOUND_PATH);
    }

    return () => robots.remove();
  }, []);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#06050a] px-4">
      <Card className="w-full max-w-lg border-border/70 bg-[#0b0913]/90 shadow-2xl shadow-violet-950/40">
        <CardContent className="pb-8 pt-8 text-center">
          <div className="mb-6 flex justify-center">
            <div className="relative">
              <div className="absolute inset-0 animate-pulse rounded-full bg-violet-600/25" />
              <AlertCircle className="relative h-16 w-16 text-violet-300" />
            </div>
          </div>

          <h1 className="mb-2 text-4xl font-bold text-white">404</h1>

          <h2 className="mb-4 text-xl font-semibold text-violet-100">Página não encontrada</h2>

          <p className="mb-8 leading-relaxed text-muted-foreground">
            O endereço acessado não existe ou foi movido.
            <br />
            Volte para o painel e continue a análise.
          </p>

          <div className="flex justify-center">
            <Button
              onClick={() => setLocation("/")}
              className="bg-gradient-to-r from-violet-600 to-purple-700 px-6 text-white hover:from-violet-500 hover:to-purple-600"
            >
              <Home className="mr-2 h-4 w-4" />
              Ir para o início
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
