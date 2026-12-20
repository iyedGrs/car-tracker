import { useTranslation } from "react-i18next";
import { CarProfile } from "./CarProfile";
import { LANGUAGES } from "./i18n";
import { Icon } from "./ui/Icon";
import { Choice } from "./ui/Sheet";
import { isIos, useInstall } from "./ui/install";
import type { Language, User } from "../shared/types";

const LANGUAGE_NAMES: Record<Language, string> = { fr: "Français", en: "English" };

export function More({ user, onLanguage }: { user: User; onLanguage: (l: Language) => void }) {
  const { t } = useTranslation();
  const { t: tu } = useTranslation("ui");
  const { t: td } = useTranslation("dashboard");
  const inst = useInstall();

  return (
    <>
      <header className="page-head"><h1>{tu("nav.more")}</h1></header>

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
      </section>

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
      </section>
    </>
  );
}
