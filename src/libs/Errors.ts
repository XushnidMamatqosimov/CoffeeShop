export enum HttpCode{
    OK = 200,
    CREATED = 201,
    NOT_MODIFIED = 304,
    BAD_REQUEST = 400,
    CONFLICT = 409,
    UNAUTHORIZED = 401,
    FORBIDDIN = 403,
    NOT_FOUND = 404,
    INTERNAL_SERVER_ERROR = 500,

}

export enum Message {
    SOMETHING_WENT_WRONG = "Something went wrong!",
    NO_DATA_FOUND = "No data is found!",
    CREATE_FAILED = "Create is failed",
    ADMIN_ALREADY_EXISTS = "An administrator account already exists. Please sign in.",
    ADMIN_SESSION_FAILED = "Account created, but sign in failed. Please sign in using your new account.",
    UPDATE_FAILED = "Update is failed",
    INVALID_INPUT = "Invalid request input",
    IDEMPOTENCY_CONFLICT = "Idempotency key conflicts with an existing request",
    PRICE_CHANGED = "Order price changed; confirm the current total",
    PAYMENT_PENDING = "Payment requires reconciliation",

    NO_MEMBER_NICK = "No member find with this nickname",
    TOKEN_CREATION_FAILED = "Token creation failed",
    USED_MEMBER_NIKC ="Used NickName",
    BLOCKED_USER = "You have been blocked by CoffeeShop!!!",
    USED_NICK_PHONE = "Your are using already used phone or nickname",
    WRONG_PASSWORD = "Password is wrong",
    NOT_AUTHENTICATED = "You are not authenticated, Please login first",
}

class Errors extends Error{
    public code: HttpCode;
    public message: Message;

    static standard ={
        code: HttpCode.INTERNAL_SERVER_ERROR,
        message: Message.SOMETHING_WENT_WRONG
    };

    constructor(statusCode: HttpCode, statusMessage: Message){
        super();
        this.code = statusCode, 
        this.message = statusMessage;
    };
}

export default Errors;
