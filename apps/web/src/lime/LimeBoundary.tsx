// If the lab's AR view throws (no WebGL, a bad pack, anything), the student sees what happened and a way forward, never a
// blank screen.
import { Component, type ReactNode } from 'react';
import { navigate } from '../lib/nav';
import { getLanguage } from '../lib/prefs';
import { LIME_CHAPTER } from './content';

export class LimeBoundary extends Component<{ children: ReactNode }, { error: string | null; n: number }> {
  state = { error: null as string | null, n: 0 };
  static getDerivedStateFromError(e: unknown) { return { error: String((e as Error)?.message ?? e) }; }
  componentDidCatch(e: unknown) { console.warn('[lime] the lab hit a problem', e); }
  render() {
    const ta = getLanguage() === 'ta';
    if (!this.state.error) return <div key={this.state.n} style={{ display: 'contents' }}>{this.props.children}</div>;
    return (
      <main className="page"><section className="card error" role="alert" style={{ marginTop: 16 }}>
        <h2>{ta ? 'ஆய்வகத்தில் ஒரு சிக்கல்' : 'The lab hit a problem'}</h2>
        <p>{ta ? 'உங்கள் முன்னேற்றம் பாதுகாப்பாக உள்ளது. மீண்டும் முயற்சிக்கலாம்.' : 'Your progress is safe. You can try again.'}</p>
        <p className="small muted">{this.state.error}</p>
        <div className="row"><button className="btn" onClick={() => navigate(`/chapter/${LIME_CHAPTER}`)}>{ta ? 'பின்' : 'Back'}</button><button className="btn primary" onClick={() => this.setState({ error: null, n: this.state.n + 1 })}>{ta ? 'மீண்டும் முயற்சி' : 'Try again'}</button></div>
      </section></main>
    );
  }
}
