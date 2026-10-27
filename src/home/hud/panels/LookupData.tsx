import { hud } from '../../../content/hud';
import { TICK_ROWS } from '../boot';
import { Panel } from '../Panel';

export function LookupData() {
  return (
    <Panel label="LOOKUP_DATA" area="lookup">
      <table className="hud-table hud-lookup">
        <tbody>
          {hud.lookup.map((r, i) => (
            <tr key={r.code} data-row="">
              <th scope="row">{r.code}</th>
              <td className="num" data-count="" data-tick={TICK_ROWS.includes(i) ? '' : undefined}>
                {r.value}
              </td>
              <td className="hud-minibars" aria-hidden="true">
                {r.bars.map((b, i) => (
                  <span key={i} className="hud-minibar" style={{ width: `${Math.round(b * 100)}%` }} />
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
