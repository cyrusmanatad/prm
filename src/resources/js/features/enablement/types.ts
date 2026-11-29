/** Partner setup (D45, Part A). Payout values are always masked here; revealing is a separate JSON request. */
export type PayoutKind = 'bank' | 'gcash' | 'maya' | 'paypal';
export type ContractStatus = 'awaiting' | 'submitted' | 'changes_requested' | 'accepted';
export type ScanState = 'pending' | 'clean' | 'rejected' | 'unscanned';

export type SetupProfile = {
    business_name: string;
    contact_name: string;
    phone: string;
    email: string;
    street: string;
    city: string;
    region: string;
    postal_code: string;
    country: string;
    updated_at?: string;
};
export type PayoutSnapshot = {
    kind: PayoutKind;
    bank_name: string;
    branch: string;
    holder_name: string;
    masked: string;
    preferred: boolean;
};
export type PayoutMethod = PayoutSnapshot & { id: string; version: number };
export type ContractFile = { id: string; name: string; size: number; scan_state: ScanState; created_at: string };
export type ContractTemplate = ContractFile & { version: number };
export type Submission = ContractFile & {
    state: 'submitted' | 'changes_requested' | 'accepted' | 'superseded';
    reason: string | null;
    template_id: string;
    version: number;
    decided_at: string | null;
};

// Brand
export type PartnerRow = {
    partnership_id: string;
    partner_name: string;
    /** False for an ended relationship the Brand still holds records for. */
    active: boolean;
    profile_shared: boolean;
    contract: ContractStatus;
    payout: PayoutSnapshot | null;
    payout_changed: boolean;
    updated_at: string | null;
};
export type BrandFigures = {
    partners: number;
    complete: number;
    contracts: number;
    changes: number;
    not_started: number;
};
export type BrandPanel = {
    partnership_id: string;
    partner_name: string;
    active: boolean;
    profile: SetupProfile | null;
    profile_shared_at: string | null;
    payout:
        (PayoutSnapshot & { changed_at: string | null; previous_masked: string | null; acknowledged: boolean }) | null;
    template: ContractTemplate | null;
    contract: ContractStatus;
    submissions: Submission[];
    history: { at: string; text: string }[];
};
export type Templates = {
    default: (ContractTemplate & { signed: number })[];
    partners: (ContractTemplate & { partnership_id: string; partner_name: string; versions: number })[];
};
export type RevealedPayout = {
    kind: PayoutKind;
    bank_name: string;
    branch: string;
    holder_name: string;
    value: string;
};

// Partner
export type BrandSetup = {
    partnership_id: string;
    brand_name: string;
    connected_at: string | null;
    profile_shared_at: string | null;
    payout: (PayoutSnapshot & { method_id: string }) | null;
    contract: ContractStatus;
    submission: Submission | null;
    template: ContractTemplate | null;
};
export type PartnerContract = BrandSetup & { history: Submission[] };
