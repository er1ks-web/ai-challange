import Avatar from "@/components/Avatar";
import { getSetupStatuses } from "@/lib/setup";
import { choosePlayer } from "../actions";

export const dynamic = "force-dynamic";

export default async function Welcome() {
  const statuses = await getSetupStatuses();
  return (
    <div className="welcome">
      <div className="welcome-head">
        <span className="brand-mark" style={{ width: 40, height: 40, borderRadius: 11 }} aria-hidden="true" />
        <h1>Who are you?</h1>
        <p className="muted">Pick your player. You'll set up your own AI influencer next.</p>
      </div>
      <div className="grid grid-2">
        {statuses.map(({ participant: p, profile, stepsDone }) => (
          <form key={p.id} action={choosePlayer} className="card card-pad pick">
            <input type="hidden" name="participant" value={p.id} />
            <Avatar name={profile ? p.name : String(p.slot)} color={p.color} src={profile ? p.avatar_url : null} size={64} />
            <div>
              <div className="pick-name">{profile ? p.name : `Player ${p.slot}`}</div>
              <div className="muted small">
                {!p.claimed_at ? "Not taken yet" : profile ? `Setup ${stepsDone}/4 done` : "Setup started"}
              </div>
            </div>
            <button className={`btn ${p.claimed_at ? "" : "primary"}`} style={{ width: "100%" }}>
              {p.claimed_at ? `I'm ${profile ? p.name : `Player ${p.slot}`}` : "This is me"}
            </button>
          </form>
        ))}
      </div>
    </div>
  );
}
