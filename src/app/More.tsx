import { useTranslation } from "react-i18next";
import { CarProfile } from "./CarProfile";
import { LANGUAGES } from "./i18n";
import { Icon } from "./ui/Icon";
import { Choice } from "./ui/Sheet";
import type { Language, User } from "../shared/types";

const LANGUAGE_NAMES: Record<Language, string> = { fr: "Français", en: "English" };

export function More({ user, onLanguage }: { user: User; onLanguage: (l: Language) => void }) {
  const { t } = useTranslation();
  const { t: tu } = useTranslation("ui");
  const { t: td } = useTranslation("dashboard");

  return (
    <>
      <header className="page-head"><h1>{tu("nav.more")}</h1></header>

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
