import { hud } from '../../../content/hud';
import { Panel } from '../Panel';

export function MatrixData() {
  return (
    <Panel label="MATRIX_DATA" area="matrix">
      <table className="hud-table hud-matrix">
        <tbody>
          {hud.matrix.map((row, r) => (
            <tr key={r} data-row="">
              {row.map((v, c) => (
                <td key={c} data-count="">
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
