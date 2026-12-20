import { useTranslation } from "react-i18next";
import { BAR_LITERS, TANK_BARS, TANK_CAPACITY_L, barFill, type TankEstimate } from "../../shared/tank";

/** The 8-bar tank gauge: dark = what was in the tank, light = what this fill-up adds. Bars animate as numbers change. */
export function TankGauge({ est }: { est: TankEstimate }) {
  const { t } = useTranslation("ui");
  const bars = Array.from({ length: TANK_BARS }, (_, i) => i);
  const num = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return (
    <div className={`tank ${est.verdict}`} role="img"
      aria-label={t("tank.summary", { before: num(est.before_l), added: num(est.added_l), after: num(Math.min(est.after_l, TANK_CAPACITY_L)) })}>
      <div className="tank-bars" aria-hidden="true">
        <span className="tank-end">E</span>
        {bars.map((i) => (
          <span key={i} className="tank-bar">
            <span className="tank-add" style={{ height: `${barFill(est.after_l, i) * 100}%` }} />
            <span className="tank-had" style={{ height: `${barFill(est.before_l, i) * 100}%` }} />
          </span>
        ))}
        <span className="tank-end">F</span>
      </div>
      <p className="tank-line">
        <strong>{t("tank.sum", { before: num(est.before_l), added: num(est.added_l), after: num(est.after_l) })}</strong>
        <span className="muted"> · {t(`tank.${est.verdict}`)}</span>
      </p>
      <p className="muted small">{t("tank.bar", { liters: BAR_LITERS.toLocaleString(undefined, { maximumFractionDigits: 2 }), total: TANK_CAPACITY_L })}</p>
    </div>
  );
}
