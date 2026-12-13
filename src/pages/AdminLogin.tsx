import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { signIn } from "@/lib/api";

export default function AdminLogin() {
  const [email, setEmail] = useState("admin@julesforher.co.za");
  const [password, setPassword] = useState("");
  const login = useMutation({ mutationFn: () => signIn(email, password) });
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (login.isPending) return;
    const profile = await login.mutateAsync().catch(() => null);
    if (!profile) return;
    queryClient.setQueryData(["admin", "profile"], profile);
    toast.success(`Welcome back, ${profile.name}`);
    await navigate({ to: "/admin" });
  };

  return (
    <main className="grid min-h-dvh bg-[#FBF8F6] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]">
      <div className="relative hidden overflow-hidden bg-wine-dark lg:block">
        <img src="https://images.unsplash.com/photo-1613966561243-c6959a886009?w=1000&q=80&auto=format&fit=crop" alt="" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-wine-dark/95 via-wine-dark/10 to-transparent" />
        <div className="absolute bottom-0 px-10 pb-10 text-[#FADADD] font-brittany text-6xl leading-none">Jules For Her</div>
      </div>
      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-wine hover:underline"><ArrowLeft className="size-4" aria-hidden="true" /> Back to storefront</Link>
          <form onSubmit={submit} className="admin-card space-y-5 p-5 sm:p-8" data-testid="admin-login-form">
            <div className="font-brittany text-4xl leading-none text-wine lg:hidden">Jules For Her</div>
            <h1 className="font-serif text-4xl font-semibold leading-tight text-[#2E1C1E]">Boutique admin</h1>
            <label className="admin-label">Email
              <input required type="email" autoComplete="username" data-testid="admin-email" className="admin-field" value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label className="admin-label">Password
              <input required type="password" autoComplete="current-password" data-testid="admin-password" className="admin-field" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            {login.isError && <p role="alert" className="rounded-lg bg-[#FBE9E7] p-3 text-sm text-[#8C3135]">{login.error.message}</p>}
            <button type="submit" disabled={login.isPending} data-testid="admin-login-submit" className="admin-button w-full">
              {login.isPending ? "Signing in…" : "Sign in"} <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
