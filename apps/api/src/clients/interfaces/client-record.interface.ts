export interface ClientRecord {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  whatsappOptInAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateClientRecordInput {
  fullName: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
}

export interface UpdateClientRecordInput {
  fullName?: string;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
}

export interface ClientsRepositoryPort {
  list(): Promise<ClientRecord[]>;
  findById(id: string): Promise<ClientRecord | undefined>;
  create(input: CreateClientRecordInput): Promise<ClientRecord>;
  update(id: string, input: UpdateClientRecordInput): Promise<ClientRecord | undefined>;
  remove(id: string): Promise<{ id: string } | undefined>;
}
