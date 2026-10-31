import Button from './Button';
import Modal from './Modal';

/**
 * Asks before something hard to undo, such as deleting. Pass `confirm` as
 * { title, message, label, danger, onConfirm } to open it, or null to close it.
 */
export default function ConfirmModal({ confirm, processing = false, onClose }) {
    return (
        <Modal
            open={confirm !== null}
            onClose={onClose}
            title={confirm?.title ?? ''}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button variant={confirm?.danger === false ? 'primary' : 'danger'} loading={processing} onClick={() => confirm?.onConfirm()}>
                        {confirm?.label ?? 'Delete'}
                    </Button>
                </>
            }
        >
            <p className="text-sm text-ink-2">{confirm?.message}</p>
        </Modal>
    );
}
