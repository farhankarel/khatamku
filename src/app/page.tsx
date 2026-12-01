import { Logo } from "@/components/brand/Logo";
import { Motif } from "@/components/brand/Motif";
import { InstagramIcon, XIcon, YoutubeIcon } from "@/components/brand/SocialIcons";
import { LinkButton } from "@/components/ui/Button";
import { TrackerEntry } from "@/components/landing/TrackerEntry";

export default function Landing() {
  return (
    <>
      <main id="main" className="bg-canvas">
        <section className="mx-auto grid w-full max-w-6xl gap-8 px-4 pt-8 sm:px-8 lg:min-h-[min(46rem,100dvh)] lg:grid-cols-2 lg:items-center lg:gap-12 lg:pt-12">
          <div className="flex flex-col items-center lg:items-start">
            <Logo className="lg:self-start" />
            <h1 className="mt-10 self-start text-[2rem] font-bold leading-tight sm:text-5xl lg:text-6xl">
              Khatam Qur’an <span className="text-brand">adalah perjalanan,</span> bukan perlombaan
            </h1>
            <LinkButton href="/setup" className="mt-8 sm:max-w-sm">
              Atur Target Khatam
            </LinkButton>
            <TrackerEntry />
          </div>
          <Motif className="-mx-4 h-[clamp(34rem,150vw,50rem)] sm:-mx-8 lg:mx-0 lg:h-[min(44rem,90dvh)] lg:self-stretch" />
        </section>
      </main>

      <footer className="on-light bg-white text-text-dark">
        <div className="relative mx-auto w-full max-w-6xl overflow-hidden px-6 py-10 sm:px-8">
          <div aria-hidden className="absolute -right-24 top-24 size-56 rounded-full bg-surface-light" />
          <div className="relative grid gap-8 lg:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="brightness-100">
                  <FooterLogo />
                </div>
                <ul className="flex items-center gap-4 text-text-dark lg:hidden" aria-label="Media sosial (segera hadir)">
                  <SocialStub label="X"><XIcon /></SocialStub>
                  <SocialStub label="Instagram"><InstagramIcon /></SocialStub>
                  <SocialStub label="YouTube"><YoutubeIcon /></SocialStub>
                </ul>
              </div>
              <p id="tentang" className="mt-4 max-w-sm text-base leading-relaxed text-brand-action">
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

            <div className="flex flex-col gap-6">
              <ul className="hidden items-center gap-4 lg:flex" aria-label="Media sosial (segera hadir)">
                <SocialStub label="X"><XIcon /></SocialStub>
                <SocialStub label="Instagram"><InstagramIcon /></SocialStub>
                <SocialStub label="YouTube"><YoutubeIcon /></SocialStub>
              </ul>
              <LinkButton href="/setup" className="sm:max-w-sm">
                Atur Target Khatam
              </LinkButton>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

function FooterLogo() {
  return <Logo width={96} />;
}

function SocialStub({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li title={`${label} — segera hadir`} className="opacity-80">
      {children}
      <span className="sr-only">{label} (segera hadir)</span>
    </li>
  );
}
