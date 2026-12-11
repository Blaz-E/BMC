import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { getSession, logoutAction, type Role } from "@/lib/session";

const roleLabel: Record<Role, string> = {
  ORGANIZER: "Panitia",
  SPONSOR: "Sponsor",
  PLAYER: "Player",
  ADMIN: "Admin",
};

const roleHome: Record<Role, string> = {
  ORGANIZER: "/organizer",
  SPONSOR: "/sponsor",
  PLAYER: "/player",
  ADMIN: "/admin",
};

// only show items the current role can actually open
const navAll: Array<{ href: string; label: string; roles: Role[] | "all" }> = [
  { href: "/tournaments", label: "Turnamen", roles: "all" },
  { href: "/lfg", label: "LFG", roles: ["ORGANIZER", "SPONSOR", "PLAYER", "ADMIN"] },
  { href: "/player/subscription", label: "Langganan", roles: ["PLAYER"] },
  { href: "/sponsors", label: "Sponsor", roles: ["ORGANIZER", "SPONSOR", "ADMIN"] },
  { href: "/help", label: "Bantuan", roles: "all" },
];

const navItems = (role?: Role | null) =>
  navAll.filter(
    (item) =>
      item.roles === "all" || (role != null && item.roles.includes(role))
  );

export async function Navbar({ active }: { active?: string }) {
  const session = await getSession();
  return (
    <header className="no-print sticky top-0 z-40 border-b-4 border-black bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-3">
          <span className="h-10 w-10 overflow-hidden rounded-lg border-[3px] border-black bg-black shadow-bruta-sm">
            <Image
              src="/icon.png"
              alt="Logo Nge-Sport"
              width={40}
              height={40}
              className="h-full w-full object-cover"
              priority
            />
          </span>
          <span className="whitespace-nowrap font-display text-base font-black tracking-tight text-cream sm:text-xl">
            NGE-SPORT
          </span>
        </Link>
        <nav className="hidden items-center gap-1 font-body text-sm font-medium md:flex">
          {navItems(session?.role).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-lg px-3 py-2 transition-colors hover:bg-paperdark hover:text-cream",
                active === item.href ? "text-sun" : "text-mutedcream"
              )}
              aria-current={active === item.href ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {session ? (
          <div className="hidden items-center gap-3 md:flex">
            <div className="hidden text-right lg:block">
              <p className="max-w-[12rem] truncate font-display text-[11px] font-bold uppercase tracking-wide text-cream">
                {session.name}
              </p>
            </div>
            <Link
              href={roleHome[session.role]}
              aria-current={active === roleHome[session.role] ? "page" : undefined}
              className={cn(
                "inline-block rounded-xl border-[3px] border-black px-3 py-2 font-display text-[11px] font-bold uppercase tracking-wide sm:px-4",
                active === roleHome[session.role] ? "bg-sun text-black" : "bg-paperdark text-cream hover:bg-elevated"
              )}
            >
              {roleLabel[session.role]}
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="bruta-press cursor-pointer rounded-xl border-[3px] border-black bg-elevated px-3 py-2 font-display text-[11px] font-bold uppercase tracking-wide text-cream shadow-bruta-sm"
              >
                Keluar
              </button>
            </form>
          </div>
        ) : (
          <Link
            href="/login"
            className="bruta-press hidden rounded-xl border-[3px] border-black bg-arena md:inline-block px-4 py-2 font-display text-xs font-bold uppercase tracking-wide text-white shadow-bruta sm:px-5 sm:py-3 sm:text-sm"
          >
            Masuk
          </Link>
        )}

        <details className="md:hidden">
          <summary className="cursor-pointer list-none rounded-xl border-[3px] border-black bg-paperdark px-3 py-2 font-display text-[11px] font-bold uppercase text-cream">
            Menu ☰
          </summary>
          <nav aria-label="Menu seluler" className="absolute inset-x-0 top-full flex flex-col border-y-4 border-black bg-card px-4 py-2 font-body text-sm font-medium">
            {session && (
              <Link href={roleHome[session.role]} aria-current={active === roleHome[session.role] ? "page" : undefined} className={cn("py-3", active === roleHome[session.role] ? "text-sun" : "text-cream")}>
                Dashboard {roleLabel[session.role]}
              </Link>
            )}
            {navItems(session?.role).map((item) => (
              <Link key={item.href} href={item.href} aria-current={active === item.href ? "page" : undefined} className={cn("py-3", active === item.href ? "text-sun" : "text-mutedcream")}>
                {item.label}
              </Link>
            ))}
            {!session && (
              <Link href="/login" className="py-3 font-bold text-sun">
                Masuk
              </Link>
            )}
            {session && (
              <form action={logoutAction}>
                <button type="submit" className="w-full cursor-pointer py-3 text-left text-poppink">
                  Keluar ({session.name})
                </button>
              </form>
            )}
          </nav>
        </details>
      </div>
    </header>
  );
}

export async function Footer() {
  const session = await getSession();
  const account = session
    ? [{ href: roleHome[session.role], label: `Dashboard ${roleLabel[session.role]}` }]
    : [{ href: "/login", label: "Masuk" }, { href: "/register", label: "Daftar" }];
  const list = (items: Array<{ href: string; label: string }>) => (
    <ul className="mt-3 space-y-2 font-body text-sm text-mutedcream">
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className="hover:text-cream">
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <footer className="border-t-4 border-black bg-card">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <div className="flex items-center gap-3">
            <span className="h-9 w-9 overflow-hidden rounded-lg border-[3px] border-black bg-black">
              <Image
                src="/icon.png"
                alt="Logo Nge-Sport"
                width={36}
                height={36}
                className="h-full w-full object-cover"
              />
            </span>
            <span className="font-display text-lg font-black text-cream">
              NGE-SPORT
            </span>
          </div>
          <p className="mt-3 max-w-xs font-body text-sm text-mutedcream">
            Platform turnamen e-sports kampus: bracket otomatis, matchmaking
            sponsor UMKM, dan LFG dalam satu tempat.
          </p>
        </div>
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-widest text-sun">
            Jelajahi
          </p>
          {list(navItems(session?.role))}
        </div>
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-widest text-sun">
            Akun
          </p>
          {list(account)}
        </div>
      </div>
      <div className="border-t-2 border-black/40">
        <p className="mx-auto max-w-6xl px-4 py-4 font-body text-xs text-mutedcream">
          © 2026 NGE-SPORT. Platform manajemen turnamen e-sports dan kemitraan
          sponsor UMKM untuk komunitas &amp; kampus.
        </p>
      </div>
    </footer>
  );
}
