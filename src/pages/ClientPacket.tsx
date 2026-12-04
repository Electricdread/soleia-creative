import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, BookOpen, FolderOpen, MessagesSquare } from 'lucide-react';
import { creativeSessionLink } from '@/lib/packetSessionLink';
import { format, parseISO } from 'date-fns';
import soleiaLogo from '@/assets/soleia-wide-logo.png';
import { Button } from '@/components/ui/button';
import { FINALS_FOLDER, FINAL_SLOTS } from '@/lib/finalSlots';

interface Inclusion {
  heading: string;
  body: string;
}

interface Packet {
  title: string;
  client_name: string | null;
  event_date: string | null;
  intro: string | null;
  inclusions: Inclusion[];
  scope: string | null;
  creative_guide_url: string | null;
  drive_folder_url: string | null;
  kind: 'pre_call' | 'creative_pre_call' | null;
}

const DEFAULT_GUIDE_URL = 'https://soleiacreative.app/creative-guide/services';

/**
 * Send the packet's guide button to Services.
 *
 * Packets created before Services became the entry point stored the guide root,
 * which lands a client on the venue introduction and leaves them to find what
 * they are actually deciding on. Existing rows are upgraded here at render, so
 * live packet links behave correctly without rewriting stored data. A deliberate
 * deep link — a specific section or sub-page — is left exactly as authored.
 */
function resolveGuideUrl(stored?: string | null): string {
  const url = stored?.trim();
  if (!url) return DEFAULT_GUIDE_URL;
  // A hash or query means someone aimed at something specific — leave it be.
  if (url.includes('#') || url.includes('?')) return url;
  // Only the bare guide root (optionally with a trailing slash) is upgraded.
  return /\/creative-guide\/?$/.test(url) ? DEFAULT_GUIDE_URL : url;
}

export default function ClientPacket() {
  const { token } = useParams<{ token: string }>();
  const [packet, setPacket] = useState<Packet | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    (async () => {
      if (!token) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const { data: rows, error } = await supabase
        .rpc('get_packet_by_token', { p_token: token });
      const data: any = Array.isArray(rows) ? rows[0] : rows;
      if (error || !data) {
        setNotFound(true);
      } else {
        setPacket({
          ...(data as any),
          kind: ((data as any).kind ?? 'pre_call') as Packet['kind'],
          inclusions: Array.isArray(data.inclusions) ? (data.inclusions as unknown as Inclusion[]) : [],
        });
      }
      setLoading(false);
    })();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (notFound || !packet) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <h1 className="font-display text-2xl text-foreground mb-2">Packet not available</h1>
          <p className="text-muted-foreground">This packet may have been unpublished or the link is invalid.</p>
        </div>
      </div>
    );
  }

  const guideUrl = resolveGuideUrl(packet.creative_guide_url);
  // A packet that opens a creative session instead of the guide goes to a
  // client who knows the room: its Drive folder is the asset drop alone.
  const sessionUrl = creativeSessionLink(packet.creative_guide_url);
  const assetDropOnly = packet.kind === 'creative_pre_call' || !!sessionUrl;

  return (
    <div className="panel-base min-h-screen bg-background">
      <header className="border-b border-border bg-card/40">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 flex flex-col items-center text-center">
          <img src={soleiaLogo} alt="Soleia" className="h-12 w-auto object-contain mb-4" />
          <h1 className="font-display text-3xl sm:text-4xl text-foreground">{packet.title}</h1>
          {(packet.client_name || packet.event_date) && (
            <p className="text-muted-foreground mt-2">
              {packet.client_name}
              {packet.client_name && packet.event_date && ' · '}
              {packet.event_date && format(parseISO(packet.event_date), 'MMMM d, yyyy')}
            </p>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {packet.intro && (
          <section className="card-elevated bg-card border border-border rounded-lg p-6 shadow-card">
            <p className="text-foreground/90 leading-relaxed whitespace-pre-wrap">{packet.intro}</p>
          </section>
        )}

        <section className="grid sm:grid-cols-2 gap-3">
          {sessionUrl ? (
            <a href={sessionUrl} target="_blank" rel="noreferrer" className="block sm:col-span-2">
              <div className="card-elevated bg-card border border-primary/40 hover:border-primary/70 rounded-lg p-6 shadow-card transition-colors">
                <div className="flex items-center gap-3 mb-1">
                  <MessagesSquare className="w-6 h-6 text-primary" />
                  <h3 className="font-display text-xl text-primary">Open your Creative Session</h3>
                </div>
                <p className="text-sm text-foreground/80">
                  Your questionnaire and ideas, with comments to reply on each one.
                </p>
              </div>
            </a>
          ) : (
            <a href={guideUrl} target="_blank" rel="noreferrer" className="block sm:col-span-2">
              <div className="card-elevated bg-card border border-primary/40 hover:border-primary/70 rounded-lg p-6 shadow-card transition-colors">
                <div className="flex items-center gap-3 mb-1">
                  <BookOpen className="w-6 h-6 text-primary" />
                  <h3 className="font-display text-xl text-primary">Open the Soleia Creative Guide</h3>
                </div>
                <p className="text-sm text-foreground/80">
                  {packet.kind === 'creative_pre_call'
                    ? 'Review before our creative pre-call — venue, LED canvas and delivery specs.'
                    : 'Living guide — venue, LED canvas and delivery specs.'}
                </p>
              </div>
            </a>
          )}
          {packet.drive_folder_url && (
            <a href={packet.drive_folder_url} target="_blank" rel="noreferrer" className="block sm:col-span-2">
              <div className="card-elevated bg-card border border-primary/30 hover:border-primary/60 rounded-lg p-5 shadow-card transition-colors">
                <div className="flex items-center gap-3 mb-1">
                  <FolderOpen className="w-5 h-5 text-primary" />
                  <h3 className="font-display text-lg text-primary">
                    {assetDropOnly ? 'Upload your assets' : 'Shared Drive Folder'}
                  </h3>
                </div>
                <p className="text-sm text-foreground/80">
                  {assetDropOnly
                    ? 'Drop logos, brand assets, references and inspiration into the Client Asset Collect folder.'
                    : 'Creative Guide files, Pixel Map and your Client Asset Collect.'}
                </p>
                {/* Said here as well as in the folder itself, because a file in
                    the wrong place is not picked up and nobody finds out. An
                    asset-drop folder has no 04_Finals, so it is not mentioned. */}
                {!assetDropOnly && (
                  <p className="mt-2 text-xs leading-relaxed text-foreground/60">
                    Finished content goes in <span className="text-primary">{FINALS_FOLDER}</span>, in the
                    subfolder for the screens it plays on — {FINAL_SLOTS.map((f) => f.folder).join(', ')}.
                  </p>
                )}
              </div>
            </a>
          )}
        </section>

        {packet.inclusions.length > 0 && (
          <section>
            <h2 className="font-display text-2xl text-foreground mb-4">Inclusions</h2>
            <div className="grid gap-3">
              {packet.inclusions.map((inc, i) => (
                <div
                  key={i}
                  className="card-elevated bg-card border border-border rounded-lg p-5 shadow-card"
                >
                  {inc.heading && (
                    <h3 className="font-display text-lg text-primary mb-2">{inc.heading}</h3>
                  )}
                  {inc.body && (
                    <p className="text-foreground/85 leading-relaxed whitespace-pre-wrap">{inc.body}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {packet.scope && (
          <section className="card-elevated bg-card border border-border rounded-lg p-6 shadow-card">
            <h2 className="font-display text-2xl text-foreground mb-3">Scope of Work</h2>
            <p className="text-foreground/85 leading-relaxed whitespace-pre-wrap">{packet.scope}</p>
          </section>
        )}

        {!packet.scope && (
          <div className="flex justify-center pt-2">
            <Button asChild>
              <a href={guideUrl} target="_blank" rel="noreferrer">Open Creative Guide</a>
            </Button>
          </div>
        )}
      </main>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground/70">
        © {new Date().getFullYear()} Soleia Creative Team
      </footer>
    </div>
  );
}
