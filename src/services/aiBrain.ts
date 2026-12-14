export async function understandReport(text: string, context?: any): Promise<any> {
  const res = await fetch('/api/ai/brain/understand', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, context })
  });
  if (!res.ok) return null;
  return res.json();
}

export async function runBrainCycle(text: string, context?: any): Promise<any> {
  const res = await fetch('/api/ai/brain/cycle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, context })
  });
  if (!res.ok) return null;
  return res.json();
}

export async function searchBrain(query: string): Promise<any> {
  const res = await fetch(`/api/ai/brain/search?text=${encodeURIComponent(query)}`);
  if (!res.ok) return null;
  return res.json();
}

export async function recordCorrection(content: string, context?: string): Promise<any> {
  const res = await fetch('/api/knowledge/correction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, context })
  });
  if (!res.ok) return null;
  return res.json();
}
