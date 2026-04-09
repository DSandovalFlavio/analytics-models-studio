import { useState, useEffect, useRef, createContext, useContext, type ReactNode } from 'react';
import { X } from 'lucide-react';

// ─── Confirm Dialog ───────────────────────────────────

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'default';
}

interface PromptOptions {
  title: string;
  message: string;
  placeholder?: string;
  confirmLabel?: string;
  defaultValue?: string;
}

interface DialogContextType {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextType | null>(null);

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used within DialogProvider');
  return ctx;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [confirmState, setConfirmState] = useState<{
    opts: ConfirmOptions;
    resolve: (v: boolean) => void;
  } | null>(null);

  const [promptState, setPromptState] = useState<{
    opts: PromptOptions;
    resolve: (v: string | null) => void;
  } | null>(null);

  const [promptValue, setPromptValue] = useState('');
  const promptRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (promptState && promptRef.current) {
      promptRef.current.focus();
    }
  }, [promptState]);

  const confirm = (opts: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ opts, resolve });
    });
  };

  const prompt = (opts: PromptOptions): Promise<string | null> => {
    return new Promise((resolve) => {
      setPromptValue(opts.defaultValue || '');
      setPromptState({ opts, resolve });
    });
  };

  const handleConfirmYes = () => {
    confirmState?.resolve(true);
    setConfirmState(null);
  };
  const handleConfirmNo = () => {
    confirmState?.resolve(false);
    setConfirmState(null);
  };
  const handlePromptOk = () => {
    promptState?.resolve(promptValue.trim() || null);
    setPromptState(null);
  };
  const handlePromptCancel = () => {
    promptState?.resolve(null);
    setPromptState(null);
  };

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}

      {/* Confirm Modal */}
      {confirmState && (
        <div className="dialog-overlay" onClick={handleConfirmNo}>
          <div className="dialog-box" onClick={e => e.stopPropagation()}>
            <div className="dialog-header">
              <h3>{confirmState.opts.title}</h3>
              <button className="dialog-close" onClick={handleConfirmNo}><X size={16} /></button>
            </div>
            <p className="dialog-message">{confirmState.opts.message}</p>
            <div className="dialog-actions">
              <button className="btn btn-secondary btn-sm" onClick={handleConfirmNo}>
                {confirmState.opts.cancelLabel || 'Cancel'}
              </button>
              <button
                className={`btn btn-sm ${confirmState.opts.variant === 'danger' ? 'btn-danger' : 'btn-primary'}`}
                onClick={handleConfirmYes}
              >
                {confirmState.opts.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Modal */}
      {promptState && (
        <div className="dialog-overlay" onClick={handlePromptCancel}>
          <div className="dialog-box" onClick={e => e.stopPropagation()}>
            <div className="dialog-header">
              <h3>{promptState.opts.title}</h3>
              <button className="dialog-close" onClick={handlePromptCancel}><X size={16} /></button>
            </div>
            <p className="dialog-message">{promptState.opts.message}</p>
            <input
              ref={promptRef}
              className="form-input"
              value={promptValue}
              onChange={e => setPromptValue(e.target.value)}
              placeholder={promptState.opts.placeholder || ''}
              onKeyDown={e => e.key === 'Enter' && handlePromptOk()}
              style={{ marginTop: '12px' }}
            />
            <div className="dialog-actions">
              <button className="btn btn-secondary btn-sm" onClick={handlePromptCancel}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={handlePromptOk} disabled={!promptValue.trim()}>
                {promptState.opts.confirmLabel || 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}
