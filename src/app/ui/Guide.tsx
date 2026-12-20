import { useTranslation } from "react-i18next";
import { Sheet } from "./Sheet";

const STEPS = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;

/** "How to use the app" sheet. Opened from the Home tab and from More. */
export function GuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation("ui");
  return (
    <Sheet open={open} onClose={onClose} title={t("guide.title")}>
      <div className="guide">
        <p className="muted">{t("guide.intro")}</p>
        <ol className="guide-steps">
          {STEPS.map((k) => (
            <li key={k}>
              <strong>{t(`guide.${k}.title`)}</strong>
              <span className="muted">{t(`guide.${k}.body`)}</span>
            </li>
          ))}
        </ol>
        <p className="muted small">{t("guide.tip")}</p>
        <button type="button" className="btn btn-block" onClick={onClose}>{t("guide.done")}</button>
      </div>
    </Sheet>
  );
}
