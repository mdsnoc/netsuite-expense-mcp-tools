/**
 * Custom Tool Script for Expense Report Operations
 * This script creates MCP tools that AI agents can use to interact with expense reports
 * 
 * Note: Custom Tool scripts don't use @NScriptType annotations
 * They are deployed via SDF with the customtool object type
 */
define(['N/record', 'N/query'], function(record, query) {

    /**
     * Search for expense reports with various filters
     * @param {Object} params - Search parameters
     * @returns {Object} Search results
     */
    function searchExpenseReports(params) {
        try {
            let suiteQL = `
                SELECT 
                    id,
                    tranid as documentNumber,
                    entity as employeeId,
                    BUILTIN.DF(entity) as employeeName,
                    trandate as date,
                    status,
                    approvalstatus as approvalStatus,
                    total,
                    currency,
                    memo
                FROM transaction
                WHERE recordtype = 'expensereport'
            `;
            
            let conditions = [];
            
            if (params.employeeId) {
                conditions.push(`entity = ${params.employeeId}`);
            }
            
            if (params.dateFrom && params.dateTo) {
                conditions.push(`trandate BETWEEN '${params.dateFrom}' AND '${params.dateTo}'`);
            }
            
            if (params.status) {
                conditions.push(`status = '${params.status}'`);
            }
            
            if (conditions.length > 0) {
                suiteQL += ' AND ' + conditions.join(' AND ');
            }
            
            suiteQL += ' ORDER BY trandate DESC LIMIT 100';
            
            const queryResult = query.runSuiteQL({
                query: suiteQL
            });
            
            const results = queryResult.asMappedResults();
            
            return {
                success: true,
                count: results.length,
                data: results
            };
            
        } catch (e) {
            return {
                success: false,
                error: e.message
            };
        }
    }

    /**
     * Get detailed information about a specific expense report
     * @param {Object} params - Parameters
     * @returns {Object} Expense report details
     */
    function getExpenseReportDetails(params) {
        try {
            if (!params.reportId) {
                throw new Error('Report ID is required');
            }

            const expenseReport = record.load({
                type: record.Type.EXPENSE_REPORT,
                id: params.reportId
            });

            // Get header information
            const headerData = {
                id: expenseReport.id,
                tranId: expenseReport.getValue('tranid'),
                employee: {
                    id: expenseReport.getValue('entity'),
                    name: expenseReport.getText('entity')
                },
                date: expenseReport.getValue('trandate'),
                status: expenseReport.getText('status'),
                approvalStatus: expenseReport.getText('approvalstatus'),
                total: expenseReport.getValue('total'),
                currency: expenseReport.getText('currency'),
                memo: expenseReport.getValue('memo'),
                subsidiary: expenseReport.getText('subsidiary'),
                department: expenseReport.getText('department'),
                class: expenseReport.getText('class'),
                location: expenseReport.getText('location')
            };

            // Get expense lines
            const lineCount = expenseReport.getLineCount({ sublistId: 'expense' });
            const lines = [];
            
            for (let i = 0; i < lineCount; i++) {
                lines.push({
                    line: i + 1,
                    category: expenseReport.getSublistText({
                        sublistId: 'expense',
                        fieldId: 'category',
                        line: i
                    }),
                    date: expenseReport.getSublistValue({
                        sublistId: 'expense',
                        fieldId: 'expensedate',
                        line: i
                    }),
                    amount: expenseReport.getSublistValue({
                        sublistId: 'expense',
                        fieldId: 'amount',
                        line: i
                    }),
                    currency: expenseReport.getSublistText({
                        sublistId: 'expense',
                        fieldId: 'currency',
                        line: i
                    }),
                    memo: expenseReport.getSublistValue({
                        sublistId: 'expense',
                        fieldId: 'memo',
                        line: i
                    }),
                    department: expenseReport.getSublistText({
                        sublistId: 'expense',
                        fieldId: 'department',
                        line: i
                    }),
                    class: expenseReport.getSublistText({
                        sublistId: 'expense',
                        fieldId: 'class',
                        line: i
                    }),
                    location: expenseReport.getSublistText({
                        sublistId: 'expense',
                        fieldId: 'location',
                        line: i
                    })
                });
            }

            return {
                success: true,
                data: {
                    header: headerData,
                    lines: lines,
                    lineCount: lineCount
                }
            };
            
        } catch (e) {
            return {
                success: false,
                error: e.message
            };
        }
    }

    /**
     * Create a new expense report
     * @param {Object} params - Expense report parameters
     * @returns {Object} Result with new expense report ID
     */
    function createExpenseReport(params) {
        try {
            if (!params.employeeId) {
                throw new Error('Employee ID is required');
            }

            const expenseReport = record.create({
                type: record.Type.EXPENSE_REPORT,
                isDynamic: true
            });

            // Set header fields
            expenseReport.setValue({ fieldId: 'entity', value: params.employeeId });
            
            if (params.trandate) {
                expenseReport.setValue({ fieldId: 'trandate', value: new Date(params.trandate) });
            }
            
            if (params.memo) {
                expenseReport.setValue({ fieldId: 'memo', value: params.memo });
            }
            
            if (params.subsidiary) {
                expenseReport.setValue({ fieldId: 'subsidiary', value: params.subsidiary });
            }
            
            if (params.department) {
                expenseReport.setValue({ fieldId: 'department', value: params.department });
            }

            // Add expense lines
            if (params.expenses && Array.isArray(params.expenses)) {
                for (let i = 0; i < params.expenses.length; i++) {
                    const expense = params.expenses[i];
                    
                    expenseReport.selectNewLine({ sublistId: 'expense' });
                    
                    expenseReport.setCurrentSublistValue({
                        sublistId: 'expense',
                        fieldId: 'expensedate',
                        value: new Date(expense.date || params.trandate || new Date())
                    });
                    
                    expenseReport.setCurrentSublistValue({
                        sublistId: 'expense',
                        fieldId: 'category',
                        value: expense.category
                    });
                    
                    expenseReport.setCurrentSublistValue({
                        sublistId: 'expense',
                        fieldId: 'amount',
                        value: expense.amount
                    });
                    
                    if (expense.memo) {
                        expenseReport.setCurrentSublistValue({
                            sublistId: 'expense',
                            fieldId: 'memo',
                            value: expense.memo
                        });
                    }
                    
                    expenseReport.commitLine({ sublistId: 'expense' });
                }
            }

            // Save the record
            const recordId = expenseReport.save({
                enableSourcing: true,
                ignoreMandatoryFields: false
            });

            return {
                success: true,
                recordId: recordId,
                message: 'Expense report created successfully'
            };
            
        } catch (e) {
            return {
                success: false,
                error: e.message
            };
        }
    }

    /**
     * Get available expense categories
     * @returns {Object} List of expense categories
     */
    function getExpenseCategories() {
        try {
            const suiteQL = `
                SELECT 
                    id,
                    name,
                    account,
                    BUILTIN.DF(account) as accountName,
                    description
                FROM expensecategory
                WHERE isinactive = 'F'
                ORDER BY name
            `;
            
            const queryResult = query.runSuiteQL({
                query: suiteQL
            });
            
            const categories = queryResult.asMappedResults();
            
            return {
                success: true,
                data: categories
            };
            
        } catch (e) {
            return {
                success: false,
                error: e.message
            };
        }
    }

    /**
     * Get expense report summary for a period
     * @param {Object} params - Parameters
     * @returns {Object} Summary data
     */
    function getExpenseSummary(params) {
        try {
            let suiteQL = `
                SELECT 
                    COUNT(*) as totalReports,
                    SUM(total) as totalAmount,
                    AVG(total) as averageAmount,
                    BUILTIN.DF(status) as status,
                    COUNT(DISTINCT entity) as uniqueEmployees
                FROM transaction
                WHERE recordtype = 'expensereport'
            `;
            
            if (params.dateFrom && params.dateTo) {
                suiteQL += ` AND trandate BETWEEN '${params.dateFrom}' AND '${params.dateTo}'`;
            }
            
            suiteQL += ' GROUP BY status';
            
            const queryResult = query.runSuiteQL({
                query: suiteQL
            });
            
            const summary = queryResult.asMappedResults();
            
            return {
                success: true,
                data: summary
            };
            
        } catch (e) {
            return {
                success: false,
                error: e.message
            };
        }
    }

    // Return the functions that will be exposed as tools
    return {
        searchExpenseReports: searchExpenseReports,
        getExpenseReportDetails: getExpenseReportDetails,
        createExpenseReport: createExpenseReport,
        getExpenseCategories: getExpenseCategories,
        getExpenseSummary: getExpenseSummary
    };
});