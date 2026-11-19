import { prisma } from "../../lib/prisma";

// Each click is its own row, so two clicks at the same moment are both counted.
const createHit = async () => {
  const hit = await prisma.apiHit.create({
    data: {},
  });

  const count = await prisma.apiHit.count();

  return {
    id: hit.id,
    hitAt: hit.hitAt,
    count,
  };
};

const getHitCount = async () => {
  const result = await prisma.apiHit.aggregate({
    _count: { _all: true },
    _max: { hitAt: true },
  });
  return {
    count: result._count._all,
    lastHitAt: result._max.hitAt,
  };
};

export const apiHitService = {
  createHit,
  getHitCount,
};
