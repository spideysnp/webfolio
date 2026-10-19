import { useCalm } from '../engine/calm';

/** Glass badge bottom-left, shown only while calm (reduced motion) is on. */
export default function CalmBadge() {
  const calm = useCalm();
  if (!calm) return null;
  return (
    <div
      role="status"
      className="glass fixed bottom-4 left-4 z-[56] rounded-full px-3.5 py-[7px] text-xs font-bold"
    >
      Calm mode: reduced motion · press M to switch
    </div>
  );
}
