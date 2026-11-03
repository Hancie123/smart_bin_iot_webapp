import { usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

/**
 * Shows a bin's HTTPS device token right after it is issued (adding a bin or "New device
 * token"). Only its hash is stored, so this is the one chance to copy it into the firmware.
 */
export default function DeviceTokenModal() {
    const { deviceToken } = usePage().props;
    const [shown, setShown] = useState(null);

    useEffect(() => {
        if (deviceToken) setShown(deviceToken);
    }, [deviceToken]);

    if (!shown) return null;

    return (
        <Modal
            open
            onClose={() => setShown(null)}
            title={`Device token for ${shown.binName}`}
            description="Copy it into this bin's sensor now. It is not shown again; issue a new one if it is lost."
            footer={<Button onClick={() => setShown(null)}>I have copied it</Button>}
        >
            <div className="space-y-4 text-sm">
                <CopyField label="Bin code (label the sensor and the bin with it)" value={shown.code} />
                <CopyField label="Device token" value={shown.token} />
                <CopyField label="Readings URL (POST, JSON body)" value={shown.url} />
                <div>
                    <p className="text-xs text-muted">Header the sensor sends with every reading</p>
                    <code className="mt-1 block break-all rounded-md bg-wash px-3 py-2 text-xs text-ink">Authorization: Bearer {shown.token}</code>
                </div>
            </div>
        </Modal>
    );
}

function CopyField({ label, value }) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard blocked (e.g. plain HTTP): the value is still selectable by hand.
        }
    };

    return (
        <div>
            <p className="text-xs text-muted">{label}</p>
            <div className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 select-all break-all rounded-md bg-wash px-3 py-2 text-xs text-ink">{value}</code>
                <Button size="sm" variant="secondary" icon={copied ? 'check' : undefined} onClick={copy}>
                    {copied ? 'Copied' : 'Copy'}
                </Button>
            </div>
        </div>
    );
}
