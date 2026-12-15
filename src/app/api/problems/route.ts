import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const rows = await prisma.codeProblem.findMany({
    orderBy: [{ difficulty: 'asc' }, { title: 'asc' }],
  });

  const problems = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    category: r.category,
    difficulty: r.difficulty,
    description: r.description,
    functionName: r.functionName,
    starterCode: r.starterCode,
    publicTests: JSON.parse(r.publicTestsJson),
    hiddenTests: JSON.parse(r.hiddenTestsJson),
    hints: JSON.parse(r.hintsJson),
    expectedComplexity: r.expectedComplexity,
    tags: JSON.parse(r.tagsJson),
  }));

  return NextResponse.json({ problems });
}
