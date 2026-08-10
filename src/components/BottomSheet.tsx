"use client";
import {ReactNode} from "react";
import {MobileSheet} from "@/components/MobileSheet";

type Props = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  onExited?: () => void;
  dismissible?: boolean;
  className?: string;
};

export function BottomSheet(props:Props){return <MobileSheet {...props} closeLabel="Закрыть"/>}
