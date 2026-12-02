import { Capacitor, CapacitorHttp } from '@capacitor/core';

export interface LanguageSpec {
  id: string;
  label: string;
  extensions: string[];
  wandboxCompiler: string;
  runtimeLabel: string;
  hasOfflineFallback: boolean;
  defaultFilename: string;
  aptPackage: string;
  color: string;
  templateCode: string;
}

export interface RemoteCompileResponse {
  output: string;
  isError: boolean;
  exitCode: number;
  engineLabel: string;
  networkError?: string;
}

export const LANGUAGE_CATALOG: LanguageSpec[] = [
  {
    id: 'python',
    label: 'Python',
    extensions: ['.py'],
    wandboxCompiler: 'cpython-head',
    runtimeLabel: 'CPython (Linux)',
    hasOfflineFallback: true,
    defaultFilename: 'main.py',
    aptPackage: 'python3-full',
    color: '#3B82F6',
    templateCode: `class Pessoa:
    def __init__(self, nome):
        self.nome = nome

    def saudar(self):
        return f"Olá, {self.nome}! Python rodando no Ubuntu Mobile."

p = Pessoa("Ubuntu")
print(p.saudar())
for i in range(1, 4):
    print(f"Passo {i}: {i ** 2}")
`,
  },
  {
    id: 'cpp',
    label: 'C++',
    extensions: ['.cpp', '.cc', '.cxx', '.hpp'],
    wandboxCompiler: 'gcc-13.2.0',
    runtimeLabel: 'GCC 13.2 (C++)',
    hasOfflineFallback: false,
    defaultFilename: 'main.cpp',
    aptPackage: 'build-essential',
    color: '#00599C',
    templateCode: `#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {10, 20, 30, 40};
    int soma = 0;
    for (int n : nums) soma += n;
    std::cout << "C++ (GCC 13.2) no Ubuntu Mobile! Soma = " << soma << std::endl;
    return 0;
}
`,
  },
  {
    id: 'c',
    label: 'C',
    extensions: ['.c', '.h'],
    wandboxCompiler: 'gcc-13.2.0-c',
    runtimeLabel: 'GCC 13.2 (C)',
    hasOfflineFallback: false,
    defaultFilename: 'main.c',
    aptPackage: 'build-essential',
    color: '#A8B9CC',
    templateCode: `#include <stdio.h>

int main(void) {
    printf("Linguagem C (GCC 13.2) rodando no Ubuntu Mobile!\\n");
    for (int i = 1; i <= 5; i++) {
        printf("Iteração %d -> quadrado = %d\\n", i, i * i);
    }
    return 0;
}
`,
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    extensions: ['.js', '.mjs', '.cjs'],
    wandboxCompiler: 'nodejs-20.17.0',
    runtimeLabel: 'Node.js 20 LTS',
    hasOfflineFallback: true,
    defaultFilename: 'app.js',
    aptPackage: 'nodejs',
    color: '#FACC15',
    templateCode: `const linguagens = ["Python", "C++", "Rust", "Go", "JavaScript"];
console.log("Node.js rodando no Ubuntu Mobile!");
console.log("Suporte:", linguagens.join(", "));
`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    extensions: ['.ts', '.tsx'],
    wandboxCompiler: 'typescript-5.6.2',
    runtimeLabel: 'TypeScript 5.6',
    hasOfflineFallback: true,
    defaultFilename: 'app.ts',
    aptPackage: 'node-typescript',
    color: '#3178C6',
    templateCode: `interface Usuario {
  nome: string;
  nivel: number;
}

function apresentar(u: Usuario): string {
  return \`TypeScript OK -> \${u.nome} (nível \${u.nivel})\`;
}

console.log(apresentar({ nome: "Ubuntu Dev", nivel: 26 }));
`,
  },
  {
    id: 'java',
    label: 'Java',
    extensions: ['.java'],
    wandboxCompiler: 'openjdk-jdk-22+36',
    runtimeLabel: 'OpenJDK 22',
    hasOfflineFallback: false,
    defaultFilename: 'Main.java',
    aptPackage: 'openjdk-22-jdk',
    color: '#F89820',
    templateCode: `class Main {
    public static void main(String[] args) {
        System.out.println("Java OpenJDK 22 no Ubuntu Mobile!");
        int soma = 0;
        for (int i = 1; i <= 10; i++) soma += i;
        System.out.println("Soma de 1..10 = " + soma);
    }
}
`,
  },
  {
    id: 'csharp',
    label: 'C#',
    extensions: ['.cs'],
    wandboxCompiler: 'mono-6.12.0.199',
    runtimeLabel: 'Mono C# 6.12',
    hasOfflineFallback: false,
    defaultFilename: 'Program.cs',
    aptPackage: 'mono-complete',
    color: '#9B4F96',
    templateCode: `using System;

class Program {
    static void Main() {
        Console.WriteLine("C# (.NET/Mono) rodando no Ubuntu Mobile!");
        Console.WriteLine($"Data: {DateTime.UtcNow:yyyy-MM-dd}");
    }
}
`,
  },
  {
    id: 'go',
    label: 'Go',
    extensions: ['.go'],
    wandboxCompiler: 'go-1.27.4',
    runtimeLabel: 'Go 1.27',
    hasOfflineFallback: false,
    defaultFilename: 'main.go',
    aptPackage: 'golang',
    color: '#00ADD8',
    templateCode: `package main

import "fmt"

func main() {
	fmt.Println("Go 1.27 compilado no Ubuntu Mobile!")
	nums := []int{2, 4, 6, 8}
	total := 0
	for _, n := range nums {
		total += n
	}
	fmt.Printf("Total = %d\\n", total)
}
`,
  },
  {
    id: 'rust',
    label: 'Rust',
    extensions: ['.rs'],
    wandboxCompiler: 'rust-1.100.0',
    runtimeLabel: 'Rust 1.100',
    hasOfflineFallback: false,
    defaultFilename: 'main.rs',
    aptPackage: 'rustc',
    color: '#DEA584',
    templateCode: `fn main() {
    let items = [1, 2, 3, 4, 5];
    let sum: i32 = items.iter().sum();
    println!("Rust no Ubuntu Mobile! Soma = {}", sum);
}
`,
  },
  {
    id: 'php',
    label: 'PHP',
    extensions: ['.php'],
    wandboxCompiler: 'php-8.3.12',
    runtimeLabel: 'PHP 8.3',
    hasOfflineFallback: false,
    defaultFilename: 'index.php',
    aptPackage: 'php',
    color: '#777BB4',
    templateCode: `<?php
echo "PHP 8.3 rodando no Ubuntu Mobile!\\n";
$quadrados = array_map(fn($n) => $n * $n, range(1, 5));
echo "Quadrados: " . implode(", ", $quadrados) . "\\n";
`,
  },
  {
    id: 'ruby',
    label: 'Ruby',
    extensions: ['.rb'],
    wandboxCompiler: 'ruby-4.0.2',
    runtimeLabel: 'Ruby 4.0',
    hasOfflineFallback: false,
    defaultFilename: 'app.rb',
    aptPackage: 'ruby',
    color: '#CC342D',
    templateCode: `puts "Ruby 4.0 rodando no Ubuntu Mobile!"
(1..4).each { |n| puts "Linha #{n}: #{n * 10}" }
`,
  },
  {
    id: 'lua',
    label: 'Lua',
    extensions: ['.lua'],
    wandboxCompiler: 'lua-5.4.7',
    runtimeLabel: 'Lua 5.4',
    hasOfflineFallback: false,
    defaultFilename: 'script.lua',
    aptPackage: 'lua5.4',
    color: '#60A5FA',
    templateCode: `print("Lua 5.4 no Ubuntu Mobile!")
local frutas = {"Maçã", "Banana", "Uva"}
for i, v in ipairs(frutas) do
  print(i .. ": " .. v)
end
`,
  },
  {
    id: 'sql',
    label: 'SQL (SQLite)',
    extensions: ['.sql'],
    wandboxCompiler: 'sqlite-3.46.1',
    runtimeLabel: 'SQLite 3.46',
    hasOfflineFallback: true,
    defaultFilename: 'consulta.sql',
    aptPackage: 'sqlite3',
    color: '#38BDF8',
    templateCode: `CREATE TABLE produtos (id INT, nome TEXT, preco REAL);
INSERT INTO produtos VALUES (1, 'Teclado Mecânico', 289.90);
INSERT INTO produtos VALUES (2, 'Mouse Gamer', 149.50);
INSERT INTO produtos VALUES (3, 'Monitor 27', 1299.00);
SELECT id, nome, preco FROM produtos WHERE preco > 150 ORDER BY preco DESC;
SELECT COUNT(*) AS total FROM produtos;
`,
  },
  {
    id: 'swift',
    label: 'Swift',
    extensions: ['.swift'],
    wandboxCompiler: 'swift-6.0.1',
    runtimeLabel: 'Swift 6.0',
    hasOfflineFallback: false,
    defaultFilename: 'main.swift',
    aptPackage: 'swift',
    color: '#F05138',
    templateCode: `let nums = [10, 25, 40]
let total = nums.reduce(0, +)
print("Swift 6.0 no Ubuntu Mobile! Total = \\(total)")
`,
  },
  {
    id: 'zig',
    label: 'Zig',
    extensions: ['.zig'],
    wandboxCompiler: 'zig-0.16.0',
    runtimeLabel: 'Zig 0.16',
    hasOfflineFallback: false,
    defaultFilename: 'main.zig',
    aptPackage: 'zig',
    color: '#F7A41D',
    templateCode: `const std = @import("std");

pub fn main() void {
    std.debug.print("Zig compilado no Ubuntu Mobile! 7 * 6 = {d}\\n", .{7 * 6});
}
`,
  },
  {
    id: 'bash',
    label: 'Bash',
    extensions: ['.sh', '.bash'],
    wandboxCompiler: 'bash',
    runtimeLabel: 'GNU Bash 5.3',
    hasOfflineFallback: true,
    defaultFilename: 'script.sh',
    aptPackage: 'bash',
    color: '#4ADE80',
    templateCode: `#!/bin/bash
echo "Shell Bash 5.3 no Ubuntu Mobile!"
uname -a
ls -la /home/ubuntu
`,
  },
  {
    id: 'perl',
    label: 'Perl',
    extensions: ['.pl'],
    wandboxCompiler: 'perl-5.44.0',
    runtimeLabel: 'Perl 5.44',
    hasOfflineFallback: false,
    defaultFilename: 'script.pl',
    aptPackage: 'perl',
    color: '#39457E',
    templateCode: `use strict;
use warnings;
print "Perl 5.44 rodando no Ubuntu Mobile!\\n";
`,
  },
  {
    id: 'r',
    label: 'R',
    extensions: ['.r'],
    wandboxCompiler: 'r-4.4.1',
    runtimeLabel: 'R 4.4',
    hasOfflineFallback: false,
    defaultFilename: 'analise.r',
    aptPackage: 'r-base',
    color: '#276DC3',
    templateCode: `valores <- c(10, 20, 30, 45)
cat("Média =", mean(valores), "| Soma =", sum(valores), "\\n")
`,
  },
  {
    id: 'haskell',
    label: 'Haskell',
    extensions: ['.hs'],
    wandboxCompiler: 'ghc-9.10.1',
    runtimeLabel: 'GHC 9.10',
    hasOfflineFallback: false,
    defaultFilename: 'Main.hs',
    aptPackage: 'ghc',
    color: '#5E5086',
    templateCode: `main :: IO ()
main = do
  putStrLn "Haskell GHC 9.10 no Ubuntu Mobile!"
  print (sum [1..10])
`,
  },
  {
    id: 'elixir',
    label: 'Elixir',
    extensions: ['.ex', '.exs'],
    wandboxCompiler: 'elixir-1.17.3',
    runtimeLabel: 'Elixir 1.17',
    hasOfflineFallback: false,
    defaultFilename: 'app.ex',
    aptPackage: 'elixir',
    color: '#6E4A7E',
    templateCode: `IO.puts("Elixir 1.17 no Ubuntu Mobile!")
IO.inspect(Enum.map(1..5, &(&1 * 2)))
`,
  },
  {
    id: 'scala',
    label: 'Scala',
    extensions: ['.scala'],
    wandboxCompiler: 'scala-3.5.1',
    runtimeLabel: 'Scala 3.5',
    hasOfflineFallback: false,
    defaultFilename: 'Main.scala',
    aptPackage: 'scala',
    color: '#DC322F',
    templateCode: `@main def hello(): Unit =
  println("Scala 3.5 no Ubuntu Mobile!")
  println((1 to 5).map(_ * 3).mkString(", "))
`,
  },
  {
    id: 'julia',
    label: 'Julia',
    extensions: ['.jl'],
    wandboxCompiler: 'julia-1.10.5',
    runtimeLabel: 'Julia 1.10',
    hasOfflineFallback: false,
    defaultFilename: 'calc.jl',
    aptPackage: 'julia',
    color: '#9558B2',
    templateCode: `nums = [1, 2, 3, 4, 5]
println("Julia 1.10 no Ubuntu Mobile! Soma = ", sum(nums))
`,
  },
  {
    id: 'pascal',
    label: 'Pascal',
    extensions: ['.pas'],
    wandboxCompiler: 'fpc-3.2.2',
    runtimeLabel: 'FreePascal 3.2',
    hasOfflineFallback: false,
    defaultFilename: 'programa.pas',
    aptPackage: 'fp-compiler',
    color: '#EAB308',
    templateCode: `program OlaUbuntu;
begin
  writeln('FreePascal 3.2 no Ubuntu Mobile!');
end.
`,
  },
  {
    id: 'nim',
    label: 'Nim',
    extensions: ['.nim'],
    wandboxCompiler: 'nim-2.4.2',
    runtimeLabel: 'Nim 2.4',
    hasOfflineFallback: false,
    defaultFilename: 'app.nim',
    aptPackage: 'nim',
    color: '#FFE953',
    templateCode: `echo "Nim 2.4 rodando no Ubuntu Mobile!"
echo "2^10 = ", 1 shl 10
`,
  },
  {
    id: 'd',
    label: 'D',
    extensions: ['.d'],
    wandboxCompiler: 'dmd-2.109.1',
    runtimeLabel: 'DMD 2.109',
    hasOfflineFallback: false,
    defaultFilename: 'app.d',
    aptPackage: 'ldc',
    color: '#B03931',
    templateCode: `import std.stdio;

void main() {
    writeln("Linguagem D no Ubuntu Mobile!");
}
`,
  },
];

export function findLanguageById(id: string): LanguageSpec | null {
  const clean = id.trim().toLowerCase();
  return LANGUAGE_CATALOG.find((l) => l.id === clean) ?? null;
}

export function findLanguageByPath(filePath: string, source = ''): LanguageSpec | null {
  const clean = filePath.trim().toLowerCase();
  for (const spec of LANGUAGE_CATALOG) {
    if (spec.extensions.some((ext) => clean.endsWith(ext))) {
      return spec;
    }
  }
  const firstLine = source.split(/\r?\n/, 1)[0]?.trim() || '';
  if (firstLine.startsWith('#!') && firstLine.includes('python')) return findLanguageById('python');
  if (firstLine.startsWith('#!') && (firstLine.includes('bash') || firstLine.includes('/sh'))) {
    return findLanguageById('bash');
  }
  if (firstLine.startsWith('#!') && firstLine.includes('node')) return findLanguageById('javascript');
  if (firstLine.startsWith('#!') && firstLine.includes('ruby')) return findLanguageById('ruby');
  if (firstLine.startsWith('#!') && firstLine.includes('php')) return findLanguageById('php');
  return null;
}

function prepareSourceForCompiler(language: LanguageSpec, source: string): string {
  if (language.id === 'java') {
    // Wandbox compila como prog.java; remove 'public' antes de class <Nome> != prog para evitar erro de javac
    return source.replace(/\bpublic\s+(class\s+(?!prog\b)[A-Za-z_]\w*)/g, '$1');
  }
  return source;
}

interface WandboxPayloadResult {
  status?: string | number;
  signal?: string;
  compiler_output?: string;
  compiler_error?: string;
  compiler_message?: string;
  program_output?: string;
  program_error?: string;
  program_message?: string;
  output?: string;
  stderr?: string;
  stdout?: string;
}

export async function runRemoteCompiler(params: {
  language: LanguageSpec;
  source: string;
  stdin?: string;
  customEndpoint?: string;
}): Promise<RemoteCompileResponse> {
  const { language, source, stdin = '', customEndpoint = '' } = params;
  const preparedCode = prepareSourceForCompiler(language, source);
  const endpoint = customEndpoint.trim() || 'https://wandbox.org/api/compile.json';
  const payload = customEndpoint.trim()
    ? { language: language.id, compiler: language.wandboxCompiler, code: preparedCode, stdin }
    : { compiler: language.wandboxCompiler, code: preparedCode, stdin };

  try {
    let rawData: WandboxPayloadResult;
    if (Capacitor.isNativePlatform()) {
      const resp = await CapacitorHttp.post({
        url: endpoint,
        headers: { 'Content-Type': 'application/json' },
        data: payload,
        connectTimeout: 10000,
        readTimeout: 25000,
      });
      if (resp.status >= 400) {
        return {
          output: `Erro HTTP ${resp.status} do servidor Linux (${endpoint}).`,
          isError: true,
          exitCode: 1,
          engineLabel: language.runtimeLabel,
          networkError: `HTTP ${resp.status}`,
        };
      }
      rawData = typeof resp.data === 'string' ? (JSON.parse(resp.data) as WandboxPayloadResult) : resp.data;
    } else {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        return {
          output: `Erro HTTP ${resp.status} do compilador remoto.`,
          isError: true,
          exitCode: 1,
          engineLabel: language.runtimeLabel,
          networkError: `HTTP ${resp.status}`,
        };
      }
      rawData = (await resp.json()) as WandboxPayloadResult;
    }

    const exitCode = Number.parseInt(String(rawData.status ?? '0'), 10);
    const safeExit = Number.isNaN(exitCode) ? 0 : exitCode;
    const compilerMsg = (rawData.compiler_message || rawData.compiler_error || rawData.compiler_output || '').trim();
    const progOut = (rawData.program_output ?? rawData.stdout ?? rawData.output ?? '').replace(/\s+$/, '');
    const progErr = (rawData.program_error ?? rawData.stderr ?? '').trim();
    const sig = rawData.signal ? `Signal: ${rawData.signal}` : '';

    const parts = [
      compilerMsg ? `[Compilador]\n${compilerMsg}` : '',
      progOut,
      progErr ? `[stderr]\n${progErr}` : '',
      sig,
    ].filter(Boolean);

    const hasErr = safeExit !== 0 || Boolean(rawData.compiler_error) || Boolean(sig);
    return {
      output: parts.join('\n') || `(Executado com sucesso no ${language.runtimeLabel} — sem saída no console)`,
      isError: hasErr,
      exitCode: hasErr && safeExit === 0 ? 1 : safeExit,
      engineLabel: `${language.runtimeLabel} (Linux Real)`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      output: '',
      isError: true,
      exitCode: 1,
      engineLabel: language.runtimeLabel,
      networkError: msg,
    };
  }
}
