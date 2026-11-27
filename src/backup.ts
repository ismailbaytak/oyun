import { exportSaveText, parseSave, writeSave } from './save';

export function downloadSave(): void {
  const blob = new Blob([exportSaveText()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `oyun-kayit-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Dosya seçtirir, doğrular ve kayıt olarak yazar
export function pickAndImportSave(onDone: (ok: boolean, message: string) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const save = parseSave(String(reader.result));
      if (!save) {
        onDone(false, 'Dosya geçerli bir kayıt değil');
        return;
      }
      writeSave(save);
      onDone(true, 'Kayıt yüklendi');
    };
    reader.onerror = () => onDone(false, 'Dosya okunamadı');
    reader.readAsText(file);
  });

  input.click();
}