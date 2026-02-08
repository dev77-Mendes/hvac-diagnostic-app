
export interface Diagnosis {
  manufacturer: string;
  errorCode: string;
  isVRF: boolean;
  description: string;
  steps: string[];
  tools: string[];
  instruments: string[];
  timestamp: number;
}

export enum Manufacturer {
  LG = "LG",
  SAMSUNG = "Samsung",
  DAIKIN = "Daikin",
  CARRIER = "Carrier",
  FUJITSU = "Fujitsu",
  GREE = "Gree",
  MIDEA = "Midea",
  YORK = "York",
  TRANE = "Trane",
  HITACHI = "Hitachi",
  MITSUBISHI = "Mitsubishi",
  PANASONIC = "Panasonic",
  TOSHIBA = "Toshiba",
  SPRINGER = "Springer",
  ELECTROLUX = "Electrolux",
  ELGIN = "Elgin",
  KOMECO = "Komeco",
  TCL = "TCL",
  OTHER = "Outro (Especificar)"
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}