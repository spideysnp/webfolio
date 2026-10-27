import { hud } from '../../../content/hud';
import { Panel } from '../Panel';

export function MatrixData() {
  return (
    <Panel label="MATRIX_DATA" area="matrix">
      <table className="hud-table hud-matrix">
        <tbody>
          {hud.matrix.map((row, r) => (
            <tr key={r}>
              {row.map((v, c) => (
                <td key={c}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
