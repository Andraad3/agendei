
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "bookings": {
                  Row: {
                    "business_id": string,"created_at": string,"customer_email": string,"customer_name": string,"customer_phone": string,"id": string,"period": unknown,"service_id": string,"staff_id": string,"status": Database["public"]['Enums']["booking_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"customer_email": string,"customer_name": string,"customer_phone": string,"id"?: string,"period": unknown,"service_id": string,"staff_id": string,"status"?: Database["public"]['Enums']["booking_status"]
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"customer_email"?: string,"customer_name"?: string,"customer_phone"?: string,"id"?: string,"period"?: unknown,"service_id"?: string,"staff_id"?: string,"status"?: Database["public"]['Enums']["booking_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_service_id_business_id_fkey"
      columns: ["service_id","business_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "bookings_staff_id_business_id_fkey"
      columns: ["staff_id","business_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"businesses": {
                  Row: {
                    "buffer_minutes": number,"cancel_notice_minutes": number,"created_at": string,"id": string,"min_notice_minutes": number,"name": string,"owner_id": string,"slug": string,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "buffer_minutes"?: number,"cancel_notice_minutes"?: number,"created_at"?: string,"id"?: string,"min_notice_minutes"?: number,"name": string,"owner_id": string,"slug": string,"timezone": string
                  }
                  Update: {
                    "buffer_minutes"?: number,"cancel_notice_minutes"?: number,"created_at"?: string,"id"?: string,"min_notice_minutes"?: number,"name"?: string,"owner_id"?: string,"slug"?: string,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"done_at": string | null,"failed_at": string | null,"id": string,"idempotency_key": string,"last_error": string | null,"locked_at": string | null,"max_attempts": number,"payload": NonNullable<Json>,"run_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"done_at"?: string | null,"failed_at"?: string | null,"id"?: string,"idempotency_key": string,"last_error"?: string | null,"locked_at"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"run_at"?: string,"type": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"done_at"?: string | null,"failed_at"?: string | null,"id"?: string,"idempotency_key"?: string,"last_error"?: string | null,"locked_at"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"run_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"business_id": string,"created_at": string,"duration_minutes": number,"id": string,"name": string,"price_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"business_id": string,"created_at"?: string,"duration_minutes": number,"id"?: string,"name": string,"price_cents"?: number
                  }
                  Update: {
                    "active"?: boolean,"business_id"?: string,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"name"?: string,"price_cents"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "active": boolean,"business_id": string,"created_at": string,"email": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"business_id": string,"created_at"?: string,"email"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"business_id"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_services": {
                  Row: {
                    "service_id": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "service_id": string,"staff_id": string
                  }
                  Update: {
                    "service_id"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_services_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_services_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"time_off": {
                  Row: {
                    "created_at": string,"id": string,"period": unknown,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"period": unknown,"staff_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"period"?: unknown,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_off_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"working_hours": {
                  Row: {
                    "end_time": string,"id": string,"staff_id": string,"start_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "end_time": string,"id"?: string,"staff_id": string,"start_time": string,"weekday": number
                  }
                  Update: {
                    "end_time"?: string,"id"?: string,"staff_id"?: string,"start_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "working_hours_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_check_booking_slot":
{ Args: { "p_business_id": string,"p_exclude_booking_id"?: string,"p_service_id": string,"p_staff_id": string,"p_start": string }; Returns: unknown
                           },
"cancel_booking":
{ Args: { "p_booking_id": string }; Returns: {
              "business_id": string,
"created_at": string,
"customer_email": string,
"customer_name": string,
"customer_phone": string,
"id": string,
"period": unknown,
"service_id": string,
"staff_id": string,
"status": Database["public"]['Enums']["booking_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "bookings"
        isOneToOne: true
        isSetofReturn: false
      } },
"claim_jobs":
{ Args: { "p_limit": number,"p_lock_timeout"?: string,"p_types"?: (string)[] }; Returns: {
              "attempts": number,
"created_at": string,
"done_at": string | null,
"failed_at": string | null,
"id": string,
"idempotency_key": string,
"last_error": string | null,
"locked_at": string | null,
"max_attempts": number,
"payload": NonNullable<Json>,
"run_at": string,
"type": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"complete_job":
{ Args: { "p_id": string }; Returns: undefined
                           },
"create_booking":
{ Args: { "p_business_id": string,"p_customer_email": string,"p_customer_name": string,"p_customer_phone": string,"p_service_id": string,"p_staff_id": string,"p_start": string }; Returns: {
              "business_id": string,
"created_at": string,
"customer_email": string,
"customer_name": string,
"customer_phone": string,
"id": string,
"period": unknown,
"service_id": string,
"staff_id": string,
"status": Database["public"]['Enums']["booking_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "bookings"
        isOneToOne: true
        isSetofReturn: false
      } },
"fail_job":
{ Args: { "p_error": string,"p_id": string }; Returns: undefined
                           },
"get_booking_for_manage":
{ Args: { "p_booking_id": string }; Returns: {
              "booking_id": string,"business_id": string,"business_name": string,"business_slug": string,"business_timezone": string,"cancel_notice_minutes": number,"customer_first_name": string,"ends_at": string,"service_duration_minutes": number,"service_id": string,"service_name": string,"staff_id": string,"staff_name": string,"starts_at": string,"status": Database["public"]['Enums']["booking_status"]
            }[]
                           },
"get_busy_intervals":
{ Args: { "p_business_id": string,"p_from": string,"p_to": string }; Returns: {
              "ends_at": string,"kind": string,"staff_id": string,"starts_at": string
            }[]
                           },
"is_business_owner":
{ Args: { "p_business_id": string }; Returns: boolean
                           },
"is_staff_owner":
{ Args: { "p_staff_id": string }; Returns: boolean
                           },
"reschedule_booking":
{ Args: { "p_booking_id": string,"p_new_staff_id"?: string,"p_new_start": string }; Returns: {
              "business_id": string,
"created_at": string,
"customer_email": string,
"customer_name": string,
"customer_phone": string,
"id": string,
"period": unknown,
"service_id": string,
"staff_id": string,
"status": Database["public"]['Enums']["booking_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "bookings"
        isOneToOne: true
        isSetofReturn: false
      } },
"trigger_jobs_worker":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           }
          }
          Enums: {
            "booking_status": "confirmed"|"cancelled"|"completed"|"no_show"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "booking_status": ["confirmed", "cancelled", "completed", "no_show"]
          }
        }
} as const
