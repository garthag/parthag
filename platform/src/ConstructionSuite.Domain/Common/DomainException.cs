namespace ConstructionSuite.Domain.Common;

/// <summary>A business rule was broken (maps to HTTP 400).</summary>
public class DomainException(string message) : Exception(message);

/// <summary>The requested record does not exist (maps to HTTP 404).</summary>
public class NotFoundException(string message) : Exception(message);

/// <summary>The request clashes with existing data, e.g. a duplicate code (maps to HTTP 409).</summary>
public class ConflictException(string message) : Exception(message);
