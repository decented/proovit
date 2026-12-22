import type { Stop } from '@core/session/railway';
import type { Brief } from '../../worlds/valley/bay/glasshouse/types';

export async function stationBriefs(place: Stop): Promise<Record<string, Brief>> {
  if (place === 'factory') {
    const [{ mechanisms }, { automation }] = await Promise.all([
      import('../../worlds/robot-factory/mechanisms'),
      import('../../worlds/robot-factory/automation'),
    ]);
    return { ...mechanisms, ...automation };
  }
  if (place === 'village') {
    const [{ market }, { square }] = await Promise.all([
      import('../../worlds/valley/village/market'),
      import('../../worlds/valley/village/square'),
    ]);
    return { ...market, ...square };
  }
  if (place === 'depot') {
    const [{ freight }, { platform }] = await Promise.all([
      import('../../worlds/railway-island/freight'),
      import('../../worlds/railway-island/platform'),
    ]);
    return { ...freight, ...platform };
  }
  const [{ care }, { growing }] = await Promise.all([
    import('../../worlds/valley/farm/care'),
    import('../../worlds/valley/farm/growing'),
  ]);
  return { ...care, ...growing };
}
