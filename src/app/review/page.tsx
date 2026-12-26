import type { Metadata } from "next";
import WrongAnswerReviewView from "@/components/review/WrongAnswerReviewView";

export const metadata: Metadata = {
  title: "Luyện lại câu sai · Review mistakes",
  description: "Ôn tập lại các câu hỏi đã trả lời sai trên thiết bị này.",
};

export default function WrongAnswerReviewPage() {
  return <WrongAnswerReviewView />;
}
