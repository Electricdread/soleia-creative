import { useEffect, useState } from 'react';
import { AssigneePicker, type Colleague } from '@/components/admin/AssigneePicker';
import { fetchJobAssignees, saveJobAssignees } from '@/lib/jobAssignees';
import { findOrCreateJob, shouldSyncJobIdentity } from '@/lib/jobMatch';
import { syncJobIdentity } from '@/lib/jobTitle';
import { cleanClientNameOrNull } from '@/lib/clientName';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Trash2, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';

export type PacketKind = 'pre_call' | 'post_call' | 'custom' | 'creative_pre_call';
type DriveFolderMode = 'full' | 'asset_only';

/** The three versions offered for new packets. */
export const PACKET_KINDS = ['pre_call', 'post_call', 'custom'] as const;

export const PACKET_KIND_LABEL: Record<PacketKind, string> = {
  pre_call: 'Pre-Call Packet',
  post_call: 'Post-Call Packet',
  custom: 'Custom Packet',
  // Retained so existing rows render; not offered for new packets.
  creative_pre_call: 'Custom Packet (legacy)',
};

/**
 * Drive layout per version. Pre-call ships the full guide build so a client can
 * prepare; the rest only need somewhere for the client to put their brand
 * assets. Custom used to build the full guide tree — pixel map, creative guide,
 * finals — for packets raised to collect a logo, leaving folders to delete by
 * hand afterwards.
 */
export const PACKET_FOLDER_MODE: Record<PacketKind, DriveFolderMode> = {
  pre_call: 'full',
  post_call: 'asset_only',
  custom: 'asset_only',
  creative_pre_call: 'asset_only',
};

export interface PacketInclusion {
  heading: string;
  body: string;
}

export interface PacketRecord {
  id?: string;
  title: string;
  client_name: string | null;
  event_date: string | null;
  intro: string | null;
  inclusions: PacketInclusion[];
  scope: string | null;
  notes: string | null;
  creative_guide_url?: string | null;
  drive_folder_url?: string | null;
  drive_folder_id?: string | null;
  kind?: PacketKind;
  is_active?: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: PacketRecord | null;
  kind?: PacketKind;
  /** Receives the saved packet's id, so a caller can link it to what raised it. */
  onSaved: (packetId?: string) => void;
}

const DEFAULT_GUIDE_URL = 'https://soleiacreative.app/creative-guide/services';

const fullDefault = (): PacketRecord => ({
  title: 'Soleia Pre-Call Packet',
  client_name: '',
  event_date: '',
  intro:
    'Welcome — this packet prepares us for your creative pre-call with the Soleia team. ' +
    'Please review the Creative Guide ahead of our meeting and use the shared Google Drive ' +
    'folder (created on save) to drop logos, brand assets, references, and any inspiration. ' +
    'Please submit client content no later than 21 business days before your event.',
  inclusions: [
    { heading: 'Soleia Creative Guide', body: 'Our living technical & creative reference covering the venue, LED canvas, motion graphics standards and delivery specs. Open the Creative Guide link above to explore.' },
    { heading: 'Pixel Map', body: 'The master LED pixel map for the venue lives in the "02_Pixel Map" folder of your shared Drive, alongside the SOLEIA Content Delivery Guide.' },
    { heading: 'Client Asset Collect', body: 'Upload logos (vector preferred), brand colors, fonts, photography and any reference films to the "03_Client Asset Collect" folder in your shared Drive.' },
  ],
  scope:
    'Soleia delivers custom motion graphics and venue mapping for your event. Creative direction, asset preparation, encoding and on-site QC are included. Client content is due 21 business days before show date.',
  notes: '',
  creative_guide_url: DEFAULT_GUIDE_URL,
  kind: 'pre_call',
});

const creativeDefault = (): PacketRecord => ({
  title: 'Soleia Pre-Call Creative Packet',
  client_name: '',
  event_date: '',
  intro:
    'Before our creative pre-call, please review the Soleia Creative Guide using the button ' +
    'below. Then drop your logos, brand assets, references and inspiration into the shared ' +
    'Client Asset Collect folder (created on save). Client content is due 21 business days ' +
    'before your event.',
  inclusions: [
    { heading: 'Client Asset Collect', body: 'Upload logos (vector preferred), brand colors, fonts, photography and any reference films. The shared folder is automatically created when this packet is saved.' },
  ],
  scope: 'Creative pre-call review. Client content is due 21 business days before show date.',
  notes: '',
  creative_guide_url: DEFAULT_GUIDE_URL,
  kind: 'creative_pre_call',
});

const postCallDefault = (): PacketRecord => ({
  title: 'Soleia Post-Call Packet',
  client_name: '',
  event_date: '',
  intro:
    'Following our creative call — everything discussed is collected here. The shared Google ' +
    'Drive folder (created on save) is where your final assets go: logos, brand files, fonts ' +
    'and any footage we agreed you would supply. Please submit client content no later than ' +
    '21 business days before your event.',
  inclusions: [
    { heading: 'Agreed Creative Direction', body: 'The direction confirmed on our call, so the whole team is building against the same brief.' },
    { heading: 'Client Asset Collect', body: 'Upload logos (vector preferred), brand colors, fonts, photography and any reference films to the shared Drive folder.' },
    { heading: 'Delivery Schedule', body: 'Asset deadlines and the delivery dates that keep your content on the wall for show day.' },
  ],
  scope:
    'Production of the creative direction agreed on our call. Asset preparation, pixel-perfect mapping, encoding and onsite playback are included. Client content is due 21 business days before show date.',
  notes: '',
  creative_guide_url: DEFAULT_GUIDE_URL,
  kind: 'post_call',
});

const customDefault = (): PacketRecord => ({
  title: 'Soleia Creative Packet',
  client_name: '',
  event_date: '',
  intro:
    'This packet collects everything your event needs from the Soleia creative team. Review the ' +
    'Creative Guide using the button below, and use the shared Google Drive folder (created on ' +
    'save) for the materials your team has been asked to share. This custom path does not include ' +
    'service pricing. Client content is due 21 business days before your event.',
  inclusions: [
    { heading: 'Soleia Creative Guide', body: 'Our living technical & creative reference covering the venue, LED canvas, motion graphics standards and delivery specs.' },
    { heading: 'Client Asset Collect', body: 'Upload logos (vector preferred), brand colors, fonts, photography and any reference films to the shared Drive folder.' },
  ],
  scope:
    'Scope as agreed for this event. Creative direction, asset preparation, pixel-perfect mapping, encoding and onsite playback as specified.',
  notes: '',
  creative_guide_url: DEFAULT_GUIDE_URL,
  kind: 'custom',
});

/**
 * The starting copy for a packet of this kind. Exported so a caller that
 * pre-fills a new packet — the calendar event card raising one for the event
 * it is looking at — can seed the title and client without flattening the
 * kind's own intro, scope and inclusions.
 */
export const defaultFor = (k: PacketKind): PacketRecord => {
  if (k === 'post_call') return postCallDefault();
  if (k === 'custom') return customDefault();
  if (k === 'creative_pre_call') return creativeDefault();
  return fullDefault();
};

export function PacketEditor({ open, onOpenChange, initial, kind = 'pre_call', onSaved }: Props) {
  const { user } = useAuth();
  const [form, setForm] = useState<PacketRecord>(defaultFor(kind));
  const [saving, setSaving] = useState(false);
  const [assignees, setAssignees] = useState<Colleague[]>([]);
  const [customFolderMode, setCustomFolderMode] = useState<DriveFolderMode>('full');

  // An existing packet already belongs to a job, so show who is on it.
  useEffect(() => {
    if (!open || !initial?.id) { setAssignees([]); return; }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('pre_call_packets').select('job_id').eq('id', initial.id).maybeSingle();
      if (cancelled || !data?.job_id) return;
      setAssignees(await fetchJobAssignees(data.job_id));
    })();
    return () => { cancelled = true; };
  }, [open, initial?.id]);
  const effectiveKind: PacketKind = initial?.kind ?? kind;

  useEffect(() => {
    if (open) {
      // Clear any stale pointer-events lock left by a parent Radix menu
      if (typeof document !== 'undefined' && document.body.style.pointerEvents === 'none') {
        document.body.style.pointerEvents = '';
      }
      setForm(
        initial
          ? {
              ...initial,
              creative_guide_url: initial.creative_guide_url || DEFAULT_GUIDE_URL,
              inclusions: initial.inclusions?.length ? initial.inclusions : defaultFor(initial.kind ?? kind).inclusions,
              kind: initial.kind ?? kind,
            }
          : defaultFor(kind),
      );
      const packetKind = initial?.kind ?? kind;
      setCustomFolderMode(packetKind === 'custom' ? 'full' : PACKET_FOLDER_MODE[packetKind]);
    }
  }, [open, initial, kind]);

  const updateInclusion = (idx: number, field: keyof PacketInclusion, value: string) => {
    setForm((f) => ({
      ...f,
      inclusions: f.inclusions.map((inc, i) => (i === idx ? { ...inc, [field]: value } : inc)),
    }));
  };

  const addInclusion = () => setForm((f) => ({ ...f, inclusions: [...f.inclusions, { heading: '', body: '' }] }));
  const removeInclusion = (idx: number) => setForm((f) => ({ ...f, inclusions: f.inclusions.filter((_, i) => i !== idx) }));

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast.error('Title is required');
      return;
    }
    setSaving(true);
    const payload = {
      title: form.title.trim(),
      client_name: cleanClientNameOrNull(form.client_name),
      event_date: form.event_date || null,
      intro: form.intro?.trim() || null,
      inclusions: form.inclusions.filter((i) => i.heading.trim() || i.body.trim()),
      scope: form.scope?.trim() || null,
      notes: form.notes?.trim() || null,
      creative_guide_url: form.creative_guide_url?.trim() || DEFAULT_GUIDE_URL,
      kind: effectiveKind,
    };

    // A packet is usually the first thing raised for a booking, so this is
    // most often where the job gets created. Existing packets keep whatever
    // they are already attached to.
    const attached = initial?.id
      ? null
      : await findOrCreateJob({
          clientName: payload.client_name ?? '',
          eventName: payload.title ?? '',
          eventDate: payload.event_date ?? null,
        });
    const jobId = attached?.jobId;

    const dbPayload: any = { ...payload, inclusions: payload.inclusions as any };
    if (jobId) dbPayload.job_id = jobId;
    const { data: saved, error } = initial?.id
      ? await supabase.from('pre_call_packets').update(dbPayload).eq('id', initial.id).select('id, client_name, drive_folder_url, kind').maybeSingle()
      : await supabase.from('pre_call_packets').insert({ ...dbPayload, created_by: user?.id }).select('id, client_name, drive_folder_url, kind').maybeSingle();

    if (error) {
      setSaving(false);
      toast.error(error.message);
      return;
    }

    // The job is created on first save, so this has to come after it.
    const packetJobId = jobId ?? (initial?.id
      ? (await supabase.from('pre_call_packets').select('job_id').eq('id', initial.id).maybeSingle()).data?.job_id
      : null);
    if (packetJobId) await saveJobAssignees(packetJobId, assignees, user?.id);
    // The packet names the job, so a rename here is a rename everywhere —
    // except a new packet matched to its job only on shared words, which is
    // attached but not trusted to rename it.
    if (packetJobId && (initial?.id || shouldSyncJobIdentity(attached))) await syncJobIdentity(packetJobId);

    if (saved?.id && saved?.client_name && !saved?.drive_folder_url) {
      try {
        const savedKind = (saved.kind as PacketKind) ?? 'pre_call';
        const folderMode = savedKind === 'custom'
          ? customFolderMode
          : PACKET_FOLDER_MODE[savedKind] ?? 'full';
        const { data: fnData, error: fnErr } = await supabase.functions.invoke('create-client-drive-folder', {
          body: { packet_id: saved.id, folder_mode: folderMode },
        });
        if (fnErr) throw fnErr;
        if (fnData?.folderUrl) toast.success('Drive folder ready');
      } catch (e: any) {
        toast.warning(`Saved, but Drive folder failed: ${e?.message ?? 'unknown error'}`);
      }
    }

    setSaving(false);
    toast.success(initial?.id ? 'Packet updated' : 'Packet created');
    onSaved(saved?.id);
    onOpenChange(false);
  };

  const titleLabel = PACKET_KIND_LABEL[effectiveKind] ?? 'Creative Packet';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">{initial?.id ? `Edit ${titleLabel}` : `New ${titleLabel}`}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="title">Title *</Label>
              <Input id="title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="client">Client name</Label>
              <Input id="client" value={form.client_name ?? ''} onChange={(e) => setForm({ ...form, client_name: e.target.value })} />
            </div>
          </div>

          <div>
            <Label htmlFor="event_date">Event date</Label>
            <Input id="event_date" type="date" value={form.event_date ?? ''} onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
          </div>

          <div>
            <Label>Assigned to</Label>
            <div className="mt-1.5">
              <AssigneePicker value={assignees} onChange={setAssignees} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Assigned to the job, so the proposal and creative session share them. Everyone here is
              emailed when the proposal is signed and when the client submits their brief.
            </p>
          </div>

          <div>
            <Label htmlFor="guide">Creative Guide URL</Label>
            <p className="text-xs text-muted-foreground mb-1">
              Paste a creative session link here instead, for a client who already knows the room: the packet then
              opens their creative session rather than the guide.
            </p>
            <Input
              id="guide"
              type="url"
              value={form.creative_guide_url ?? ''}
              onChange={(e) => setForm({ ...form, creative_guide_url: e.target.value })}
              placeholder={DEFAULT_GUIDE_URL}
            />
            <p className="text-xs text-muted-foreground mt-1">
              {effectiveKind === 'custom'
                ? 'Choose the custom Google Drive delivery below before saving.'
                : effectiveKind === 'creative_pre_call' || effectiveKind === 'post_call'
                  ? 'Saving with a client name auto-creates a shared Drive folder with just a Client Asset Collect subfolder.'
                  : 'Saving with a client name auto-creates a shared Drive folder with Creative Guide, Pixel Map, and Client Asset Collect subfolders.'}
            </p>
          </div>

          {effectiveKind === 'custom' && (
            <div className="rounded-lg border border-border p-3">
              <Label>Custom Google Drive delivery</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Custom packets do not expose the service price sheet. Choose what the client can access in Google Drive.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCustomFolderMode('full')}
                  aria-pressed={customFolderMode === 'full'}
                  className={`rounded-md border p-3 text-left transition-colors ${customFolderMode === 'full' ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/60'}`}
                >
                  <span className="block text-sm font-medium">Full project files</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">Creative Guide project, Pixel Map, Content Delivery Guide and Client Asset Collect.</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomFolderMode('asset_only')}
                  aria-pressed={customFolderMode === 'asset_only'}
                  className={`rounded-md border p-3 text-left transition-colors ${customFolderMode === 'asset_only' ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/60'}`}
                >
                  <span className="block text-sm font-medium">Asset collection only</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">Only 03_Client Asset Collect for client source materials; no project files, Pixel Map or pricing.</span>
                </button>
              </div>
            </div>
          )}

          <div>
            <Label htmlFor="intro">Intro</Label>
            <Textarea id="intro" rows={3} value={form.intro ?? ''} onChange={(e) => setForm({ ...form, intro: e.target.value })} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Inclusions</Label>
              <Button type="button" variant="ghost" size="sm" onClick={addInclusion}>
                <Plus className="w-4 h-4 mr-1" /> Add
              </Button>
            </div>
            <div className="space-y-3">
              {form.inclusions.map((inc, i) => (
                <div key={i} className="card-elevated bg-card border border-border rounded-lg p-3 space-y-2">
                  <div className="flex gap-2">
                    <Input placeholder="Heading" value={inc.heading} onChange={(e) => updateInclusion(i, 'heading', e.target.value)} />
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeInclusion(i)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                  <Textarea placeholder="Description" rows={2} value={inc.body} onChange={(e) => updateInclusion(i, 'body', e.target.value)} />
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="scope">Scope of work</Label>
            <Textarea id="scope" rows={4} value={form.scope ?? ''} onChange={(e) => setForm({ ...form, scope: e.target.value })} />
          </div>

          <div>
            <Label htmlFor="notes">Internal notes</Label>
            <Textarea id="notes" rows={2} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
