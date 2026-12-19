import { useState, useEffect, useRef, useCallback } from 'react';

export function useNfcReader({ enabled = true, onRead }) {
  const [isScanning, setIsScanning] = useState(false);
  const [readerError, setReaderError] = useState('');
  const abortControllerRef = useRef(null);
  const onReadRef = useRef(onRead);

  useEffect(() => {
    onReadRef.current = onRead;
  }, [onRead]);

  const supportsWebNfc = typeof window !== 'undefined' && 'NDEFReader' in window;

  const stopScanning = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsScanning(false);
  }, []);

  const startScanning = useCallback(async () => {
    if (!enabled) return;
    setReaderError('');

    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      document.activeElement.blur();
    }

    setIsScanning(true);

    if (supportsWebNfc) {
      try {
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const ndef = new window.NDEFReader();
        await ndef.scan({ signal: controller.signal });

        ndef.onreading = (event) => {
          let detectedHash = event.serialNumber || '';

          if (!detectedHash && event.message?.records?.length) {
            for (const record of event.message.records) {
              if (record.recordType === 'text') {
                const decoder = new TextDecoder(record.encoding || 'utf-8');
                detectedHash = decoder.decode(record.data);
                break;
              }
            }
          }

          const clean = String(detectedHash).replace(/:/g, '').trim().toUpperCase();
          if (clean) {
            stopScanning();
            onReadRef.current?.(clean);
          }
        };

        ndef.onreadingerror = () => {
          setReaderError('Falha ao ler a tag NFC no celular. Aproxime novamente.');
        };
      } catch (err) {
        if (err.name !== 'AbortError') {
          setReaderError('Leitor NFC do aparelho indisponível. Utilize o leitor NFC USB.');
        }
      }
    }
  }, [enabled, supportsWebNfc, stopScanning]);

  useEffect(() => {
    if (!enabled || !isScanning) return;

    let buffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e) => {
      if ((e.target.tagName === 'INPUT' && !e.target.readOnly) || e.target.tagName === 'TEXTAREA') {
        return;
      }

      const now = Date.now();
      if (now - lastKeyTime > 80) {
        buffer = '';
      }

      if (e.key === 'Enter' && buffer.length >= 3) {
        e.preventDefault();
        e.stopPropagation();
        const captured = buffer.trim().toUpperCase();
        buffer = '';
        stopScanning();
        onReadRef.current?.(captured);
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }

      lastKeyTime = now;
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled, isScanning, stopScanning]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return {
    isScanning,
    supportsWebNfc,
    readerError,
    setReaderError,
    startScanning,
    stopScanning
  };
}
