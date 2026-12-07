export type Department = {
    id: number;
    name: string;
    code: string;
};

export type VisitorSummary = {
    id: number;
    name: string;
    origin: string;
    visits_this_year?: number;
};

export type Visit = {
    id: number;
    queue_number: number;
    queue_label: string;
    purpose: string;
    visit_date: string;
    status: 'waiting' | 'serving' | 'completed' | 'expired';
    call_count?: number;
    status_label: string;
    check_in_method: 'face' | 'manual';
    checked_in_at: string | null;
    serving_started_at: string | null;
    completed_at: string | null;
    visitor?: VisitorSummary;
    department?: Department;
};

export type Visitor = VisitorSummary & {
    phone: string;
    address: string | null;
    email: string | null;
    notes: string | null;
    photo_path: string | null;
    consent_at: string | null;
    visits_this_year_count?: number;
    latest_visit_at?: string | null;
    created_at: string;
};

export type DisplayDepartment = {
    id: number;
    name: string;
    code: string;
    current: { queue_label: string; is_serving: boolean } | null;
    waiting: string[];
    waiting_count: number;
};

export type DisplayAdvertisement = {
    id: number;
    title: string;
    type: 'image' | 'video';
    url: string;
    duration_seconds: number;
};

export type DisplayPayload = {
    departments: DisplayDepartment[];
    advertisements: DisplayAdvertisement[];
    voice_enabled: boolean;
};

export type VisitCalledPayload = {
    id: number;
    queue_label: string;
    queue_number: number;
    call_count: number;
    department: Department;
};
