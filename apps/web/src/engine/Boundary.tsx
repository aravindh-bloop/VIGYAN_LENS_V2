// One experiment failing must never take the app down: a render error inside an experiment shows this instead of a
// blank screen, with a way to try again, to switch on the demo mode, or to go back.
import { Component, type ReactNode } from 'react';
import { navigate } from '../lib/nav';
import { sensors } from '../sensors/service';

type Props = { id: string; children: ReactNode };
export class Boundary extends Component<Props, { error: string | null; tries: number }> {
  state = { error: null as string | null, tries: 0 };
  static getDerivedStateFromError(e: unknown) { return { error: String((e as Error)?.message ?? e) }; }
  componentDidCatch(e: unknown) { console.error('[experiment]', this.props.id, e); sensors.release(); }
  render() {
    if (!this.state.error) return <div key={this.state.tries} style={{ display: 'contents' }}>{this.props.children}</div>;
    return (
      <main className="page" role="alert"><div className="card error" style={{ marginTop: 16 }}>
        <h2>This experiment hit a problem</h2>
        <p>Nothing else is affected. You can try again, or use the demo mode (it needs no sensor).</p>
        <p className="small muted">{this.state.error.slice(0, 160)}</p>
        <div className="row">
          <button className="btn" onClick={() => navigate('/')}>Back</button>
          <button className="btn" onClick={() => { sensors.setDemo(true); this.setState((s) => ({ error: null, tries: s.tries + 1 })); }}>Demo mode</button>
          <button className="btn primary" onClick={() => this.setState((s) => ({ error: null, tries: s.tries + 1 }))}>Try again</button>
        </div>
      </div></main>
    );
  }
}
