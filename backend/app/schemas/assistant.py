from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class RetrievedSourceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    chunk_id: int | None = None
    file_path: str
    symbol_name: str | None = None
    start_line: int
    end_line: int
    retrieval_score: float
    rerank_score: float
    retrieval_method: str
    snippet: str
    cited_in_answer: bool


class AssistantChatRequest(BaseModel):
    repository_id: int = Field(gt=0)
    question: str = Field(min_length=2, max_length=4000)
    conversation_id: int | None = None
    branch: str | None = Field(default=None, max_length=120)
    top_k: int = Field(default=8, ge=1, le=20)


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    role: str
    content: str
    intent: str | None = None
    agent_workflow: str | None = None
    confidence_label: str | None = None
    latency_ms: float | None = None
    feedback_rating: int | None = None
    feedback_note: str | None = None
    created_at: datetime
    retrieved_sources: list[RetrievedSourceResponse] = Field(default_factory=list)


class ConversationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    title: str
    branch: str
    created_at: datetime
    updated_at: datetime


class ConversationDetailResponse(ConversationResponse):
    messages: list[MessageResponse] = Field(default_factory=list)


class AssistantFeedbackRequest(BaseModel):
    message_id: int = Field(gt=0)
    rating: int = Field(ge=-1, le=1)
    note: str | None = Field(default=None, max_length=1000)


class AssistantChatResponse(BaseModel):
    conversation_id: int
    user_message: MessageResponse
    assistant_message: MessageResponse
