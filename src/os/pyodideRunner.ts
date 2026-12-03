type PyodideStatus = 'idle' | 'loading' | 'ready' | 'error';

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout?: (opts: { batched: (line: string) => void }) => void;
  setStderr?: (opts: { batched: (line: string) => void }) => void;
}

const PYODIDE_BASE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

let status: PyodideStatus = 'idle';
let pyodideInstance: PyodideInstance | null = null;
let loadPromise: Promise<boolean> | null = null;

export function isPyodideReady(): boolean {
  return status === 'ready' && pyodideInstance !== null;
}

export function getPyodideStatus(): PyodideStatus {
  return status;
}

function loadScriptTag(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-pyodide="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.pyodide = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Falha ao baixar runtime Pyodide WASM'));
    document.head.appendChild(script);
  });
}

export async function preloadPyodide(onProgress?: (msg: string) => void): Promise<boolean> {
  if (isPyodideReady()) return true;
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (loadPromise) return loadPromise;

  status = 'loading';
  loadPromise = (async () => {
    try {
      onProgress?.('Baixando núcleo Python WebAssembly...');
      await loadScriptTag(`${PYODIDE_BASE_URL}pyodide.js`);
      const loader = (window as unknown as {
        loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideInstance>;
      }).loadPyodide;
      if (typeof loader !== 'function') {
        throw new Error('loadPyodide indisponível após carregar script.');
      }
      onProgress?.('Inicializando CPython 3.12 em memória...');
      pyodideInstance = await loader({ indexURL: PYODIDE_BASE_URL });
      status = 'ready';
      onProgress?.('Python 3 Real WASM pronto para uso offline!');
      return true;
    } catch {
      status = 'error';
      pyodideInstance = null;
      loadPromise = null;
      return false;
    }
  })();

  return loadPromise;
}

export async function runPythonWasm(
  source: string,
  stdin = '',
): Promise<{ output: string; isError: boolean }> {
  if (!pyodideInstance) {
    const ok = await preloadPyodide();
    if (!ok || !pyodideInstance) {
      return { output: 'Pyodide WASM não disponível no momento.', isError: true };
    }
  }

  try {
    const wrapper = [
      'import sys, io, builtins',
      '_ubuntu_out = io.StringIO()',
      '_ubuntu_err = io.StringIO()',
      `_ubuntu_lines = iter(${JSON.stringify(stdin.replace(/\r\n/g, '\n').split('\n'))})`,
      'def _ubuntu_input(prompt=""):',
      '    if prompt: _ubuntu_out.write(str(prompt))',
      '    try: return next(_ubuntu_lines)',
      '    except StopIteration: return ""',
      '_orig_out, _orig_err, _orig_in = sys.stdout, sys.stderr, builtins.input',
      'sys.stdout, sys.stderr, builtins.input = _ubuntu_out, _ubuntu_err, _ubuntu_input',
      'try:',
      `    exec(compile(${JSON.stringify(source)}, "<ubuntu>", "exec"), {"__name__": "__main__"})`,
      'finally:',
      '    sys.stdout, sys.stderr, builtins.input = _orig_out, _orig_err, _orig_in',
      '(_ubuntu_out.getvalue(), _ubuntu_err.getvalue())',
    ].join('\n');

    const res = await pyodideInstance.runPythonAsync(wrapper);
    let stdout = '';
    let stderr = '';
    if (Array.isArray(res) && res.length >= 2) {
      stdout = String(res[0] ?? '');
      stderr = String(res[1] ?? '');
    } else if (res && typeof (res as { toJs?: () => unknown[] }).toJs === 'function') {
      const arr = (res as { toJs: () => unknown[] }).toJs();
      stdout = String(arr[0] ?? '');
      stderr = String(arr[1] ?? '');
    }
    const combined = [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean).join('\n');
    return {
      output: combined || '(Python 3 WASM executado sem saída)',
      isError: Boolean(stderr.trim()),
    };
  } catch (err) {
    return {
      output: err instanceof Error ? err.message : String(err),
      isError: true,
    };
  }
}
