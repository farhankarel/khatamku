import { Logo } from "@/components/brand/Logo";
import { Motif } from "@/components/brand/Motif";
import { InstagramIcon, XIcon, YoutubeIcon } from "@/components/brand/SocialIcons";
import { LinkButton } from "@/components/ui/Button";
import { TrackerEntry } from "@/components/landing/TrackerEntry";

/** Mobile-width column on every screen size (same as the setup/tracker screens). */
export default function Landing() {
  return (
    <div className="mx-auto w-full max-w-[30rem]">
      <main id="main" className="bg-canvas">
        <section className="stagger safe-top flex flex-col items-center px-4">
          <Logo />
          <h1 className="mt-10 self-start text-[2rem] font-bold leading-tight">
            Khatam Qur’an <span className="text-brand">adalah perjalanan,</span> bukan perlombaan
          </h1>
          <LinkButton href="/setup" className="mt-8">
            Atur Target Khatam
          </LinkButton>
          <TrackerEntry />
        </section>
        <div className="rise" style={{ animationDelay: "240ms" }}><Motif className="mt-6" /></div>
      </main>

      <footer className="on-light bg-white text-text-dark">
        <div className="relative overflow-hidden px-6 py-10">
          <div aria-hidden className="absolute -right-24 top-24 size-56 rounded-full bg-surface-light" />
          <div className="relative grid gap-8">
            <div>
              <div className="flex items-start justify-between gap-4">
                <Logo width={96} />
                <ul className="flex items-center gap-4 text-text-dark" aria-label="Media sosial (segera hadir)">
                  <SocialStub label="X"><XIcon /></SocialStub>
                  <SocialStub label="Instagram"><InstagramIcon /></SocialStub>
                  <SocialStub label="YouTube"><YoutubeIcon /></SocialStub>
                </ul>
              </div>
              <p id="tentang" className="mt-4 text-base leading-relaxed text-brand-action">
                Khatam Qur’an tracker yang membantu kamu merencanakan perjalanan khatam sesuai kemampuanmu.
              </p>
            </div>

            <nav aria-label="Tentang Khatamku">
              <h2 className="text-base font-bold">Tentang Khatamku</h2>
              <ul className="mt-4 space-y-3 text-base">
                <li><a href="#tentang" className="underline-offset-4 hover:underline">Tentang Khatamku</a></li>
                {["Cerita Khatam", "Dibalik Khatam", "Kontak Kami"].map((l) => (
                  <li key={l} className="text-text-muted" title="Segera hadir">
                    {l} <span className="sr-only">(segera hadir)</span>
                  </li>
                ))}
              </ul>
            </nav>

            <LinkButton href="/setup">Atur Target Khatam</LinkButton>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SocialStub({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li title={`${label} — segera hadir`} className="opacity-80">
      {children}
      <span className="sr-only">{label} (segera hadir)</span>
    </li>
  );
}
