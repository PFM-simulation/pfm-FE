export interface Member {
  id: number;
  name: string;
  position: string;
  year: string;
  research_focus: string;
  email: string;
  image_url?: string | null;
  image_asset_id?: number | string | null;
  education: string[];
  awards: string[];
  display_order?: number;
}

export interface Alumni {
  id: number;
  name: string;
  degree: string;
  thesis: string | null;
  current_position: string | null;
  achievements: string[] | null;
  graduation_year: string;
  image_asset_ids?: Array<number | string> | null;
}
