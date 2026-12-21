import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GuideSheet } from "./ui/Guide";
import { CarProfile } from "./CarProfile";
import { OdometerHistory } from "./OdometerHistory";
import { LANGUAGES } from "./i18n";
import { Icon } from "./ui/Icon";
import { Choice, Sheet } from "./ui/Sheet";
import { isIos, useInstall } from "./ui/install";
import type { Language, User } from "../shared/types";

const LANGUAGE_NAMES: Record<Language, string> = { fr: "Français", en: "English" };

export function More({ user, onLanguage }: { user: User; onLanguage: (l: Language) => void }) {
  const { t } = useTranslation();
  const { t: tu } = useTranslation("ui");
  const { t: td } = useTranslation("dashboard");
  const inst = useInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <>
      <header className="page-head"><h1>{tu("nav.more")}</h1></header>

      <section className="block card-block">
        <button type="button" className="link-row" onClick={() => setGuideOpen(true)}>
          <span className="quick-ico"><Icon name="help" /></span>
          <span className="row-main"><strong>{tu("more.guide")}</strong><span className="muted small">{tu("more.guideHint")}</span></span>
          <Icon name="chevron" size={18} />
        </button>
      </section>
      <GuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} />

      {!inst.installed && (
        <section className="block card-block install">
          <h2><Icon name="download" /> {tu("install.title")}</h2>
          <p className="muted">{tu("install.why")}</p>
          {inst.canPrompt ? (
            <button className="btn btn-block" onClick={() => void inst.install()}>{tu("install.button")}</button>
          ) : (
            <ol className="steps">
              {(isIos() ? ["ios1", "ios2"] : ["android1", "android2"]).map((k) => <li key={k}>{tu(`install.${k}`)}</li>)}
            </ol>
          )}
        </section>
      )}

      <section className="block card-block">
        <h2><Icon name="car" /> {tu("more.car")}</h2>
        <CarProfile />
        <button type="button" className="link-row" onClick={() => setHistoryOpen(true)}>
          <span className="quick-ico"><Icon name="gauge" /></span>
          <span className="row-main"><strong>{tu("odo.title")}</strong><span className="muted small">{tu("odo.hint")}</span></span>
          <Icon name="chevron" size={18} />
        </button>
      </section>
      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title={tu("odo.title")}>
        <OdometerHistory />
      </Sheet>

      <section className="block card-block">
        <h2><Icon name="globe" /> {tu("more.language")}</h2>
        <Choice label={tu("more.language")} value={user.language} onChange={onLanguage}
          options={LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] }))} />
      </section>

      <section className="block card-block">
        <h2><Icon name="doc" /> {tu("more.data")}</h2>
        <a className="link-row" href="/api/export" download>
          <span className="quick-ico"><Icon name="download" /></span>
          <span className="row-main"><strong>{td("export")}</strong><span className="muted small">{tu("more.exportHint")}</span></span>
          <Icon name="chevron" size={18} />
        </a>
      </section>

      <section className="block card-block">
        <h2><Icon name="user" /> {tu("more.account")}</h2>
        <p className="muted">{t("auth.signedInAs", { email: user.email })}</p>
        <a className="link-row danger" href="/cdn-cgi/access/logout">
          <span className="quick-ico"><Icon name="logout" /></span>
          <span className="row-main"><strong>{tu("more.logout")}</strong><span className="muted small">{tu("more.logoutHint")}</span></span>
          <Icon name="chevron" size={18} />
        </a>
      </section>
    </>
  );
}
