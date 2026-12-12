export interface Author {
  id: string;
  name: string;
  activatedAt?: string | null;
  deactivatedAt?: string | null;
}

export interface Tag {
  id: string;
  name: string;
  activatedAt?: string | null;
  deactivatedAt?: string | null;
  usageCount?: number;
}

export interface ContentEntry {
  id: string;
  title: string;
  content: string;
  order: number;
  activatedAt?: string | null;
  deactivatedAt?: string | null;
}

export interface BlogPost extends ContentEntry {
  author: Author | null; // Use null for optional relationships
  tags: Tag[];
  createdAt: string; // ISO 8601 string
  updatedAt: string; // ISO 8601 string
}

export type WorkContent = ContentEntry;
export type GrooveJrContent = ContentEntry;
export type AboutContent = ContentEntry;

export interface Image {
  id: string;
  filename: string;
  originalName: string;
  altText: string;
  createdAt: string;
}

export interface TrackerData {
  ip: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface FilterOptions {
  page: number;
  limit: number;
  status: 'current' | 'inactive' | 'past' | 'future';
  sortField?: string;
  sortOrder?: 'asc' | 'desc';
  tags?: string[];
}
