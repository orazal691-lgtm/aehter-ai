import type { MetadataRoute } from 'next';

const BASE_URL = 'https://eather-ai.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${BASE_URL}/`,
      lastModified: new Date('2026-12-29T04:16:50.815Z'),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${BASE_URL}/founder`,
      lastModified: new Date('2026-12-29T04:16:50.621Z'),
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/chat`,
      lastModified: new Date('2026-12-27T15:59:16.850Z'),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/explore`,
      lastModified: new Date('2026-12-26T06:39:11.628Z'),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/pricing`,
      lastModified: new Date('2026-12-26T06:39:19.991Z'),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
  ];
}
